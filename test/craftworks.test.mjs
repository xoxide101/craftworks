import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const CraftWorksImport = require(path.join(rootDir, 'js', 'craftworks-import.js'));
const CraftWorksFormula = require(path.join(rootDir, 'js', 'craftworks-formula.js'));

/* Helper: build a real ZIP ArrayBuffer from { 'path/name': string | Uint8Array } */
function makeZip(entries, opts = {}) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, rawVal] of Object.entries(entries)) {
    const nameBytes = enc.encode(name);
    const dataBytes = typeof rawVal === 'string' ? enc.encode(rawVal) : new Uint8Array(rawVal);
    const method = opts.deflate ? 8 : 0;
    const payload = method === 8 ? zlib.deflateRawSync(dataBytes) : dataBytes;
    const uncompSize = opts.fakeUncompSize != null ? opts.fakeUncompSize : dataBytes.length;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lhv = new DataView(lh.buffer);
    lhv.setUint32(0, 0x04034b50, true);
    lhv.setUint16(4, 20, true);
    lhv.setUint16(8, method, true);
    lhv.setUint32(18, payload.length, true);
    lhv.setUint32(22, uncompSize, true);
    lhv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    const ch = new Uint8Array(46 + nameBytes.length);
    const chv = new DataView(ch.buffer);
    chv.setUint32(0, 0x02014b50, true);
    chv.setUint16(4, 20, true);
    chv.setUint16(6, 20, true);
    chv.setUint16(10, method, true);
    chv.setUint32(20, payload.length, true);
    chv.setUint32(24, uncompSize, true);
    chv.setUint16(28, nameBytes.length, true);
    chv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    localParts.push(lh, payload);
    centralParts.push(ch);
    offset += lh.length + payload.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, Object.keys(entries).length, true);
  ev.setUint16(10, Object.keys(entries).length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + centralSize + 22;
  const out = new Uint8Array(total);
  let ptr = 0;
  for (const p of [...localParts, ...centralParts, eocd]) {
    out.set(p, ptr);
    ptr += p.length;
  }
  return out.buffer;
}

function fakeFile(name, data) {
  const buf = typeof data === 'string'
    ? new TextEncoder().encode(data).buffer
    : (data instanceof ArrayBuffer ? data : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  return {
    name,
    async arrayBuffer() { return buf; },
    async text() { return new TextDecoder('utf-8').decode(new Uint8Array(buf)); },
  };
}

test('craftworks-import.js is standalone with zero CW. references', () => {
  const src = fs.readFileSync(path.join(rootDir, 'js', 'craftworks-import.js'), 'utf8');
  assert.equal(/\bCW\./.test(src), false, 'craftworks-import.js must not reference CW.');
  assert.equal(CraftWorksImport.v, 1);
  assert.equal(typeof CraftWorksImport.read, 'function');
  assert.equal(typeof CraftWorksImport.unzip, 'function');
  assert.equal(typeof CraftWorksImport.cleanHtml, 'function');
});

test('HTML sanitizer strips scripts, event handlers, javascript: URLs, and svg', async () => {
  const dirty = '<p>Hello <b>World</b></p><img src="x" onerror="alert(1)"><a href="javascript:alert(2)">Bad</a><script>alert(3)</script><svg onload="alert(4)"></svg>';
  const res = await CraftWorksImport.read(fakeFile('evil.html', dirty));
  assert.equal(res.kind, 'word');
  assert.match(res.html, /Hello/);
  assert.equal(/<script/i.test(res.html), false);
  assert.equal(/onerror/i.test(res.html), false);
  assert.equal(/javascript:/i.test(res.html), false);
  assert.equal(/<svg/i.test(res.html), false);
});

test('imports .docx with paragraphs', async () => {
  const zip = makeZip({
    'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>CraftWorks DOCX Test</w:t></w:r></w:p></w:body></w:document>',
  }, { deflate: true });
  const res = await CraftWorksImport.read(fakeFile('sample.docx', zip));
  assert.equal(res.kind, 'word');
  assert.equal(res.textOnly, false);
  assert.match(res.html, /CraftWorks DOCX Test/);
});

test('imports .xlsx with shared strings and numbers', async () => {
  const zip = makeZip({
    'xl/sharedStrings.xml': '<sst><si><t>Widget</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>42</v></c></row></sheetData></worksheet>',
  }, { deflate: true });
  const res = await CraftWorksImport.read(fakeFile('budget.xlsx', zip));
  assert.equal(res.kind, 'sheet');
  assert.equal(res.cells.A1, 'Widget');
  assert.equal(res.cells.B1, '42');
});

test('imports .pptx with slides', async () => {
  const zip = makeZip({
    'ppt/slides/slide1.xml': '<p:sld><a:t>Intro Deck</a:t><a:t>First bullet</a:t></p:sld>',
    'ppt/slides/slide2.xml': '<p:sld><a:t>Slide Two</a:t><a:t>Second bullet</a:t></p:sld>',
  }, { deflate: true });
  const res = await CraftWorksImport.read(fakeFile('deck.pptx', zip));
  assert.equal(res.kind, 'slides');
  assert.equal(res.slides.length, 2);
  assert.equal(res.slides[0].title, 'Intro Deck');
  assert.equal(res.slides[1].title, 'Slide Two');
});

test('imports .odt and .ods', async () => {
  const odt = makeZip({
    'content.xml': '<office:document-content><office:body><office:text><text:h>ODT Heading</text:h><text:p>ODT body paragraph.</text:p></office:text></office:body></office:document-content>',
  });
  const odtRes = await CraftWorksImport.read(fakeFile('letter.odt', odt));
  assert.equal(odtRes.kind, 'word');
  assert.match(odtRes.html, /ODT Heading/);

  const ods = makeZip({
    'content.xml': '<office:document-content><office:body><office:spreadsheet><table:table><table:table-row><table:table-cell><text:p>Alpha</text:p></table:table-cell><table:table-cell><text:p>99</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet></office:body></office:document-content>',
  });
  const odsRes = await CraftWorksImport.read(fakeFile('data.ods', ods));
  assert.equal(odsRes.kind, 'sheet');
  assert.equal(odsRes.cells.A1, 'Alpha');
  assert.equal(odsRes.cells.B1, '99');
});

test('imports .epub and sanitizes chapter HTML', async () => {
  const epub = makeZip({
    'META-INF/container.xml': '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>',
    'OEBPS/content.opf': '<package><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>',
    'OEBPS/ch1.xhtml': '<html><body><h1>Chapter 1</h1><p>Safe book text</p><script>alert(9)</script></body></html>',
  });
  const res = await CraftWorksImport.read(fakeFile('book.epub', epub));
  assert.equal(res.kind, 'word');
  assert.match(res.html, /Safe book text/);
  assert.equal(/<script/i.test(res.html), false);
});

test('imports .rtf with formatting', async () => {
  const rtf = '{\\rtf1\\ansi {\\b Bold Title}\\par Plain line.}';
  const res = await CraftWorksImport.read(fakeFile('memo.rtf', rtf));
  assert.equal(res.kind, 'word');
  assert.match(res.html, /<strong>Bold Title<\/strong>/);
  assert.match(res.html, /Plain line\./);
});

test('imports legacy .wri and flags textOnly = true', async () => {
  const text = 'Hello from Windows Write 3.1';
  const bytes = new Uint8Array(128 + text.length);
  const dv = new DataView(bytes.buffer);
  dv.setUint16(0, 0xBE31, true);
  dv.setUint32(0x0E, 128 + text.length, true);
  for (let i = 0; i < text.length; i++) bytes[128 + i] = text.charCodeAt(i);
  const res = await CraftWorksImport.read(fakeFile('old.wri', bytes));
  assert.equal(res.kind, 'word');
  assert.equal(res.textOnly, true);
  assert.match(res.text, /Hello from Windows Write 3\.1/);
});

test('imports .slk (SYLK) and .dif spreadsheets', async () => {
  const slk = 'ID;P\nC;Y1;X1;K"Item"\nC;Y1;X2;K125\nE';
  const slkRes = await CraftWorksImport.read(fakeFile('legacy.slk', slk));
  assert.equal(slkRes.kind, 'sheet');
  assert.equal(slkRes.cells.A1, 'Item');
  assert.equal(slkRes.cells.B1, '125');

  const dif = 'TABLE\n0,1\n""\nDATA\n0,0\n""\n-1,0\nBOT\n1,0\n"Label"\n0,77\nV\n-1,0\nEOD';
  const difRes = await CraftWorksImport.read(fakeFile('legacy.dif', dif));
  assert.equal(difRes.kind, 'sheet');
  assert.equal(difRes.cells.A1, 'Label');
  assert.equal(difRes.cells.B1, '77');
});

test('ZIP reader rejects zip bombs over 50 MB limit cleanly', async () => {
  const bombZip = makeZip({ 'word/document.xml': 'tiny payload' }, { fakeUncompSize: 60 * 1024 * 1024 });
  await assert.rejects(() => CraftWorksImport.unzip(bombZip), /50 MB/);
  const readRes = await CraftWorksImport.read(fakeFile('bomb.docx', bombZip));
  assert.equal(readRes, null);
});

test('CraftWorksFormula evaluates aggregates, IF, arithmetic, and guards #CYCLE', () => {
  const out = CraftWorksFormula.evaluate({
    A1: '10',
    A2: '20',
    A3: '30',
    A4: '=SUM(A1:A3)',
    A5: '=AVG(A1:A3)',
    A6: '=MIN(A1:A3)',
    A7: '=MAX(A1:A3)',
    A8: '=COUNT(A1:A3)',
    A9: '=IF(A4>50, 1, 0)',
    B1: '=B2',
    B2: '=B1',
  });
  assert.equal(out.A4, 60);
  assert.equal(out.A5, 20);
  assert.equal(out.A6, 10);
  assert.equal(out.A7, 30);
  assert.equal(out.A8, 3);
  assert.equal(out.A9, 1);
  assert.equal(out.B1, '#CYCLE');
  assert.equal(out.B2, '#CYCLE');
});

test('imports .cbz comic archive with natural page ordering and ComicInfo.xml', async () => {
  const cbz = makeZip({
    'ComicInfo.xml': '<ComicInfo><Series>Craft Heroes</Series><Number>1</Number><Writer>Alex</Writer></ComicInfo>',
    'page10.png': new Uint8Array([137, 80, 78, 71]),
    'page2.png': new Uint8Array([137, 80, 78, 71]),
    'page1.jpg': new Uint8Array([255, 216, 255]),
  });
  const res = await CraftWorksImport.read(fakeFile('issue1.cbz', cbz));
  assert.equal(res.kind, 'comic');
  assert.equal(res.pictures.length, 3);
  assert.deepEqual(res.pictures.map((p) => p.name), ['page1.jpg', 'page2.png', 'page10.png']);
  assert.match(res.html, /Craft Heroes #1/);
});

test('imports .eml email with sanitized HTML body, .vcf contact, and .ics event', async () => {
  const eml = [
    'From: Alice <alice@example.com>',
    'To: Bob <bob@example.com>',
    'Date: Mon, 14 Dec 2026 09:00:00 -0700',
    'Subject: Project Launch',
    'Content-Type: text/html; charset=utf-8',
    '',
    '<p>Ready to ship!</p><script>alert(1)</script>',
  ].join('\r\n');
  const emlRes = await CraftWorksImport.read(fakeFile('launch.eml', eml));
  assert.equal(emlRes.kind, 'word');
  assert.match(emlRes.html, /Project Launch/);
  assert.match(emlRes.html, /Ready to ship!/);
  assert.equal(/<script/i.test(emlRes.html), false);

  const vcf = 'BEGIN:VCARD\r\nFN:Jane Doe\r\nORG:Craft Suite\r\nEMAIL:jane@example.com\r\nTEL:555-0199\r\nEND:VCARD';
  const vcfRes = await CraftWorksImport.read(fakeFile('jane.vcf', vcf));
  assert.equal(vcfRes.kind, 'word');
  assert.match(vcfRes.html, /Jane Doe/);
  assert.match(vcfRes.html, /jane@example\.com/);

  const ics = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Design Sync\r\nDTSTART:20261215T140000Z\r\nLOCATION:Studio A\r\nEND:VEVENT\r\nEND:VCALENDAR';
  const icsRes = await CraftWorksImport.read(fakeFile('meeting.ics', ics));
  assert.equal(icsRes.kind, 'word');
  assert.match(icsRes.html, /Design Sync/);
  assert.match(icsRes.html, /2026-12-15 14:00 UTC/);
});

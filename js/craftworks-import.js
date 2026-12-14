/* CraftWorks Universal Document Importer & Preservation Engine (js/craftworks-import.js)
   100% offline, zero external dependencies. Faithfully imports & preserves:
   - Microsoft OOXML: .docx (Word), .xlsx (Excel), .pptx (PowerPoint) via native DecompressionStream
   - Legacy Microsoft: .wri (Windows Write), .doc / .wps (Word / MS Works binary text recovery)
   - Rich Text: .rtf (full group/control/hex/Unicode RTF -> clean HTML + preserved raw RTF)
   - Web & Plain Text: .html / .htm, .md (Markdown), .txt, .csv, .cw.json
   Always preserves rawSource so users can toggle View as Page <-> View as Code anytime. */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* --- 1. Pure-JS ZIP Reader (Stored=0 & Deflate=8 via DecompressionStream) --- */
  async function unzip(buf) {
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);
    const dec = new TextDecoder('utf-8');
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Invalid ZIP/Office archive');
    const count = view.getUint16(eocd + 10, true);
    let ptr = view.getUint32(eocd + 16, true);
    const map = new Map();
    for (let i = 0; i < count; i++) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const method = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nLen = view.getUint16(ptr + 28, true);
      const eLen = view.getUint16(ptr + 30, true);
      const cLen = view.getUint16(ptr + 32, true);
      const localOff = view.getUint32(ptr + 42, true);
      const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nLen));
      ptr += 46 + nLen + eLen + cLen;
      if (name.endsWith('/')) continue;
      const ln = view.getUint16(localOff + 26, true);
      const le = view.getUint16(localOff + 28, true);
      const start = localOff + 30 + ln + le;
      const slice = bytes.subarray(start, start + compSize);
      map.set(name, {
        async text() {
          if (method === 0) return dec.decode(slice);
          if (method === 8) {
            const ds = new DecompressionStream('deflate-raw');
            const ab = await new Response(new Blob([slice]).stream().pipeThrough(ds)).arrayBuffer();
            return dec.decode(new Uint8Array(ab));
          }
          throw new Error('Unsupported compression: ' + method);
        },
      });
    }
    return map;
  }

  /* --- 2. RTF -> Clean Formatted HTML Converter --- */
  function rtfToHtml(rtf) {
    const src = String(rtf || '');
    const skipGroups = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'footer', 'headerl', 'headerr', 'footerl', 'footerr', 'listtable', 'listoverridetable', 'revtbl', 'rsidtbl', 'mmathPr', 'themedata', 'colorschememapping', 'latentstyles', 'datastore']);
    const stack = [{ b: false, i: false, u: false, skip: false }];
    let cur = stack[0];
    let out = '';
    let para = '';

    const flushPara = () => {
      const cleaned = para
        .replace(/<\/strong><strong>/g, '')
        .replace(/<\/em><em>/g, '')
        .replace(/<\/u><u>/g, '')
        .trim();
      out += cleaned ? `<p>${cleaned}</p>` : '<p>&nbsp;</p>';
      para = '';
    };

    const wrapRun = (txt) => {
      let s = esc(txt);
      if (cur.b) s = `<strong>${s}</strong>`;
      if (cur.i) s = `<em>${s}</em>`;
      if (cur.u) s = `<u>${s}</u>`;
      return s;
    };

    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (ch === '{') {
        const next = Object.assign({}, cur);
        stack.push(next);
        cur = next;
        // Check for ignorable destination {\*\...}
        if (src[i + 1] === '\\' && src[i + 2] === '*') { cur.skip = true; i += 3; continue; }
        i++;
      } else if (ch === '}') {
        if (stack.length > 1) stack.pop();
        cur = stack[stack.length - 1];
        i++;
      } else if (ch === '\\') {
        i++;
        if (i >= src.length) break;
        const c2 = src[i];
        if (c2 === '\\' || c2 === '{' || c2 === '}') {
          if (!cur.skip) para += wrapRun(c2);
          i++;
        } else if (c2 === "'") {
          const hex = src.slice(i + 1, i + 3);
          const code = parseInt(hex, 16);
          if (!cur.skip && !Number.isNaN(code)) {
            // Windows-1252 common punctuation map
            const cp1252 = { 0x85: '…', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0xA0: ' ' };
            para += wrapRun(cp1252[code] || String.fromCharCode(code));
          }
          i += 3;
        } else if (c2 === '~') {
          if (!cur.skip) para += '&nbsp;';
          i++;
        } else if (c2 === '\r' || c2 === '\n') {
          if (!cur.skip) flushPara();
          i++;
        } else if (/[a-zA-Z]/.test(c2)) {
          let word = '';
          while (i < src.length && /[a-zA-Z]/.test(src[i])) word += src[i++];
          let numStr = '';
          if (src[i] === '-') numStr += src[i++];
          while (i < src.length && /[0-9]/.test(src[i])) numStr += src[i++];
          if (src[i] === ' ') i++;
          const num = numStr !== '' ? Number(numStr) : null;

          if (skipGroups.has(word)) { cur.skip = true; continue; }
          if (cur.skip) continue;

          if (word === 'par') flushPara();
          else if (word === 'line') para += '<br>';
          else if (word === 'tab') para += '&emsp;';
          else if (word === 'b') cur.b = num !== 0;
          else if (word === 'i') cur.i = num !== 0;
          else if (word === 'ul') cur.u = num !== 0;
          else if (word === 'ulnone') cur.u = false;
          else if (word === 'plain') { cur.b = false; cur.i = false; cur.u = false; }
          else if (word === 'u' && num != null) {
            const code = num < 0 ? num + 65536 : num;
            para += wrapRun(String.fromCharCode(code));
            if (src[i] === '?') i++;
          }
        } else {
          i++;
        }
      } else if (ch === '\r' || ch === '\n') {
        i++;
      } else {
        if (!cur.skip) para += wrapRun(ch);
        i++;
      }
    }
    if (para.trim()) flushPara();
    return out || '<p>(Empty RTF document)</p>';
  }

  /* --- 3. Windows Write (.wri) Binary Parser --- */
  function parseWri(buf) {
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);
    if (bytes.length > 128) {
      const ident = view.getUint16(0, true);
      if (ident === 0xBE31 || ident === 0xBE32) {
        // Classic Windows Write header: text starts at byte 0x80 (128), ends at fcMac (uint32 at offset 0x0E)
        const fcMac = Math.min(bytes.length, view.getUint32(0x0E, true));
        if (fcMac > 128) {
          const textSlice = bytes.subarray(128, fcMac);
          let raw = '';
          for (let i = 0; i < textSlice.length; i++) {
            const b = textSlice[i];
            if (b === 0x0D) raw += '\n';
            else if (b === 0x0A) continue;
            else if (b === 0x09 || b >= 0x20) raw += String.fromCharCode(b);
          }
          return raw.trim();
        }
      }
    }
    return extractLegacyBinaryText(buf);
  }

  /* --- 4. Legacy .doc / .wps Binary Text Recovery --- */
  function extractLegacyBinaryText(buf) {
    const bytes = new Uint8Array(buf);
    // Try UTF-16LE runs (Word 97-2003) and ASCII/Latin-1 runs
    const utf16Runs = [];
    let cur16 = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = bytes[i] | (bytes[i + 1] << 8);
      if (code === 0x0D || code === 0x0A || code === 0x09 || (code >= 0x20 && code <= 0x7E) || (code >= 0xA0 && code <= 0x024F)) {
        cur16 += code === 0x0D ? '\n' : String.fromCharCode(code);
      } else {
        if (cur16.trim().length >= 16) utf16Runs.push(cur16.trim());
        cur16 = '';
      }
    }
    if (cur16.trim().length >= 16) utf16Runs.push(cur16.trim());

    const asciiRuns = [];
    let curA = '';
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b === 0x0D || b === 0x0A || b === 0x09 || (b >= 0x20 && b <= 0x7E)) {
        curA += b === 0x0D ? '\n' : String.fromCharCode(b);
      } else {
        if (curA.trim().length >= 16 && !/^(Root Entry|WordDocument|1Table|0Table|SummaryInformation|Microsoft|Normal\.dot)/i.test(curA.trim())) {
          asciiRuns.push(curA.trim());
        }
        curA = '';
      }
    }
    if (curA.trim().length >= 16) asciiRuns.push(curA.trim());

    const t16 = utf16Runs.join('\n\n');
    const tA = asciiRuns.join('\n\n');
    return (t16.length >= tA.length * 0.6 && t16.length > 20) ? t16 : (tA || t16 || '(No readable text found in binary file)');
  }

  /* --- 5. Microsoft OOXML (.docx, .xlsx, .pptx) --- */
  async function parseDocx(buf) {
    const files = await unzip(buf);
    const entry = files.get('word/document.xml');
    if (!entry) throw new Error('word/document.xml not found in .docx');
    const xmlStr = await entry.text();
    const xml = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const body = xml.getElementsByTagNameNS('*', 'body')[0] || xml.documentElement;
    let html = '';

    const renderP = (p) => {
      let styleVal = '';
      const pStyle = p.getElementsByTagNameNS('*', 'pStyle')[0];
      if (pStyle) styleVal = (pStyle.getAttribute('w:val') || pStyle.getAttribute('val') || '').toLowerCase();
      let inner = '';
      const runs = p.getElementsByTagNameNS('*', 'r');
      for (const r of runs) {
        const rPr = r.getElementsByTagNameNS('*', 'rPr')[0];
        const isB = rPr && rPr.getElementsByTagNameNS('*', 'b').length > 0;
        const isI = rPr && rPr.getElementsByTagNameNS('*', 'i').length > 0;
        const isU = rPr && rPr.getElementsByTagNameNS('*', 'u').length > 0;
        let t = '';
        for (const ch of r.childNodes) {
          const ln = ch.localName || ch.nodeName;
          if (ln === 't') t += esc(ch.textContent || '');
          else if (ln === 'br') t += '<br>';
          else if (ln === 'tab') t += '&emsp;';
        }
        if (!t) continue;
        if (isB) t = `<strong>${t}</strong>`;
        if (isI) t = `<em>${t}</em>`;
        if (isU) t = `<u>${t}</u>`;
        inner += t;
      }
      if (!inner.trim()) return '<p>&nbsp;</p>';
      if (styleVal.includes('heading1') || styleVal === 'title') return `<h1>${inner}</h1>`;
      if (styleVal.includes('heading2') || styleVal === 'subtitle') return `<h2>${inner}</h2>`;
      if (styleVal.includes('heading3')) return `<h3>${inner}</h3>`;
      return `<p>${inner}</p>`;
    };

    for (const node of body.childNodes) {
      const ln = node.localName || node.nodeName;
      if (ln === 'p') {
        html += renderP(node);
      } else if (ln === 'tbl') {
        html += '<table>';
        const rows = node.getElementsByTagNameNS('*', 'tr');
        for (const tr of rows) {
          html += '<tr>';
          const cells = tr.getElementsByTagNameNS('*', 'tc');
          for (const tc of cells) {
            let cellHtml = '';
            for (const p of tc.getElementsByTagNameNS('*', 'p')) cellHtml += renderP(p);
            html += `<td>${cellHtml}</td>`;
          }
          html += '</tr>';
        }
        html += '</table>';
      }
    }
    return { html: html || '<p>(Empty DOCX)</p>', rawSource: xmlStr };
  }

  async function parseXlsx(buf) {
    const files = await unzip(buf);
    const shared = [];
    if (files.has('xl/sharedStrings.xml')) {
      const ssXml = new DOMParser().parseFromString(await files.get('xl/sharedStrings.xml').text(), 'application/xml');
      for (const si of ssXml.getElementsByTagNameNS('*', 'si')) {
        shared.push(si.textContent || '');
      }
    }
    let sheetKey = 'xl/worksheets/sheet1.xml';
    if (!files.has(sheetKey)) {
      for (const k of files.keys()) if (k.startsWith('xl/worksheets/sheet') && k.endsWith('.xml')) { sheetKey = k; break; }
    }
    if (!files.has(sheetKey)) throw new Error('No worksheet found in .xlsx');
    const xmlStr = await files.get(sheetKey).text();
    const xml = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const cells = {};
    for (const c of xml.getElementsByTagNameNS('*', 'c')) {
      const ref = c.getAttribute('r');
      const t = c.getAttribute('t');
      const fEl = c.getElementsByTagNameNS('*', 'f')[0];
      const vEl = c.getElementsByTagNameNS('*', 'v')[0];
      const isEl = c.getElementsByTagNameNS('*', 'is')[0];
      if (!ref) continue;
      if (fEl && fEl.textContent) cells[ref] = '=' + fEl.textContent;
      else if (t === 's' && vEl) cells[ref] = shared[Number(vEl.textContent)] ?? '';
      else if (t === 'inlineStr' && isEl) cells[ref] = isEl.textContent || '';
      else if (vEl) cells[ref] = vEl.textContent || '';
    }
    return { cells, rawSource: xmlStr };
  }

  async function parsePptx(buf) {
    const files = await unzip(buf);
    const slideKeys = [...files.keys()]
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    const slides = [];
    const rawParts = [];
    for (const k of slideKeys) {
      const xmlStr = await files.get(k).text();
      rawParts.push(`<!-- ${k} -->\n` + xmlStr);
      const xml = new DOMParser().parseFromString(xmlStr, 'application/xml');
      const paras = [];
      for (const p of xml.getElementsByTagNameNS('*', 'p')) {
        const txt = (p.textContent || '').trim();
        if (txt) paras.push(txt);
      }
      slides.push({
        title: paras[0] || `Slide ${slides.length + 1}`,
        subtitle: paras.length > 2 ? paras[1] : '',
        body: paras.slice(paras.length > 2 ? 2 : 1).map((x) => '• ' + x).join('\n'),
        notes: '',
      });
    }
    return { slides: slides.length ? slides : [{ title: 'Empty PPTX', subtitle: '', body: '', notes: '' }], rawSource: rawParts.join('\n\n') };
  }

  /* --- 5b. OpenDocument (.odt/.ott/.sxw, .ods/.ots/.sxc, .odp/.otp/.sxi + Flat .fodt/.fods/.fodp) --- */
  function parseOdfTextXml(xmlStr) {
    const xml = new DOMParser().parseFromString(xmlStr, 'application/xml');
    let html = '';
    for (const node of xml.getElementsByTagNameNS('*', 'p')) {
      const t = (node.textContent || '').trim();
      html += t ? `<p>${esc(t)}</p>` : '<p>&nbsp;</p>';
    }
    return { html: html || '<p>(Empty OpenDocument)</p>', rawSource: xmlStr };
  }

  function parseOdfSheetXml(xmlStr) {
    const xml = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const cells = {};
    const table = xml.getElementsByTagNameNS('*', 'table')[0];
    if (table) {
      let r = 0;
      for (const tr of table.getElementsByTagNameNS('*', 'table-row')) {
        let c = 0;
        for (const tc of tr.getElementsByTagNameNS('*', 'table-cell')) {
          const rep = Math.min(26, Number(tc.getAttribute('table:number-columns-repeated') || tc.getAttribute('number-columns-repeated') || 1));
          const val = (tc.getAttribute('office:value') || tc.textContent || '').trim();
          if (val !== '') {
            const col = String.fromCharCode(65 + (c % 26));
            cells[col + (r + 1)] = val;
          }
          c += rep;
          if (c >= 26) break;
        }
        r++;
        if (r >= 200) break;
      }
    }
    return { cells, rawSource: xmlStr };
  }

  function parseOdfPresXml(xmlStr) {
    const xml = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const slides = [];
    for (const pg of xml.getElementsByTagNameNS('*', 'page')) {
      const paras = [];
      for (const p of pg.getElementsByTagNameNS('*', 'p')) {
        const t = (p.textContent || '').trim();
        if (t) paras.push(t);
      }
      slides.push({
        title: paras[0] || `Slide ${slides.length + 1}`,
        subtitle: paras.length > 2 ? paras[1] : '',
        body: paras.slice(paras.length > 2 ? 2 : 1).map((x) => '• ' + x).join('\n'),
        notes: '',
      });
    }
    return { slides: slides.length ? slides : [{ title: 'Empty Presentation', subtitle: '', body: '', notes: '' }], rawSource: xmlStr };
  }

  async function parseOdt(buf) {
    const files = await unzip(buf);
    if (!files.has('content.xml')) throw new Error('content.xml not found in archive');
    return parseOdfTextXml(await files.get('content.xml').text());
  }

  async function parseOds(buf) {
    const files = await unzip(buf);
    if (!files.has('content.xml')) throw new Error('content.xml not found in archive');
    return parseOdfSheetXml(await files.get('content.xml').text());
  }

  async function parseOdp(buf) {
    const files = await unzip(buf);
    if (!files.has('content.xml')) throw new Error('content.xml not found in archive');
    return parseOdfPresXml(await files.get('content.xml').text());
  }

  /* --- 5c. Interchange Formats: SYLK (.slk/.sylk), DIF (.dif), MHTML (.mht/.mhtml), AbiWord/FB2 XML --- */
  function parseSylk(text) {
    const cells = {};
    let curR = 1, curC = 1;
    String(text || '').split(/\r?\n/).forEach((line) => {
      if (!line.startsWith('C;')) return;
      const parts = line.split(';');
      let val = null;
      parts.forEach((p) => {
        if (p.startsWith('Y')) curR = Number(p.slice(1)) || curR;
        else if (p.startsWith('X')) curC = Number(p.slice(1)) || curC;
        else if (p.startsWith('K')) val = p.slice(1).replace(/^"|"$/g, '');
      });
      if (val !== null && curC >= 1 && curC <= 26 && curR >= 1 && curR <= 200) {
        cells[String.fromCharCode(64 + curC) + curR] = val;
      }
    });
    return cells;
  }

  function parseDif(text) {
    const cells = {};
    const lines = String(text || '').split(/\r?\n/);
    let inData = false, r = 0, c = 0;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i].trim();
      if (ln === 'DATA') { inData = true; i += 2; continue; }
      if (!inData) continue;
      if (ln === '-1,0') {
        const next = (lines[++i] || '').trim();
        if (next === 'BOT') { r++; c = 0; }
        else if (next === 'EOD') break;
      } else if (/^[01],/.test(ln)) {
        const [t, num] = ln.split(',');
        const strVal = (lines[++i] || '').trim().replace(/^"|"$/g, '');
        const val = t === '0' ? (num || '').trim() : strVal;
        if (r >= 1 && c < 26 && val !== '' && val !== 'V') {
          cells[String.fromCharCode(65 + c) + r] = val;
        }
        c++;
      }
    }
    return cells;
  }

  function parseMhtml(raw) {
    const m = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(raw);
    const html = (m ? m[1] : raw).replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    return html;
  }

  function parseXmlDoc(raw) {
    const xml = new DOMParser().parseFromString(raw, 'application/xml');
    const ps = [...xml.getElementsByTagNameNS('*', 'p')];
    if (ps.length) return ps.map((p) => `<p>${esc((p.textContent || '').trim())}</p>`).join('');
    return `<pre>${esc(raw)}</pre>`;
  }

  function parseDelimited(text, sep) {
    const cells = {};
    String(text || '').split(/\r?\n/).forEach((ln, r) => {
      if (!ln.trim() || r >= 200) return;
      ln.split(sep).forEach((val, c) => {
        const clean = val.replace(/^"|"$/g, '').trim();
        if (clean !== '' && c < 26) cells[String.fromCharCode(65 + c) + (r + 1)] = clean;
      });
    });
    return cells;
  }

  /* --- 6. Plain Text & Markdown to Preserved Page HTML --- */
  function plainToHtml(txt, title) {
    const paras = String(txt || '').split(/\r?\n\r?\n+/);
    const body = paras.map((p) => `<p>${esc(p).replace(/\r?\n/g, '<br>')}</p>`).join('');
    return (title ? `<h2>${esc(title)}</h2>` : '') + (body || '<p></p>');
  }

  function mdToHtml(md) {
    const lines = String(md || '').split(/\r?\n/);
    let html = '', inUl = false;
    lines.forEach((raw) => {
      let line = esc(raw)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
      if (/^###\s+/.test(raw)) { if (inUl) { html += '</ul>'; inUl = false; } html += `<h3>${line.replace(/^###\s+/, '')}</h3>`; }
      else if (/^##\s+/.test(raw)) { if (inUl) { html += '</ul>'; inUl = false; } html += `<h2>${line.replace(/^##\s+/, '')}</h2>`; }
      else if (/^#\s+/.test(raw)) { if (inUl) { html += '</ul>'; inUl = false; } html += `<h1>${line.replace(/^#\s+/, '')}</h1>`; }
      else if (/^\s*[-*]\s+/.test(raw)) {
        if (!inUl) { html += '<ul>'; inUl = true; }
        html += `<li>${line.replace(/^\s*[-*]\s+/, '')}</li>`;
      } else {
        if (inUl) { html += '</ul>'; inUl = false; }
        html += line.trim() ? `<p>${line}</p>` : '';
      }
    });
    if (inUl) html += '</ul>';
    return html || '<p></p>';
  }

  /* --- Master File Importer --- */
  async function importFile(file) {
    const name = file.name || 'Imported';
    const low = name.toLowerCase();
    const ext = (low.match(/\.([a-z0-9]+)$/) || ['', ''])[1];
    const baseName = name.replace(/\.[^.]+$/, '');

    // Modern MS Word OOXML (standard, macro-enabled & templates)
    if (['docx', 'docm', 'dotx', 'dotm'].includes(ext)) {
      const res = await parseDocx(await file.arrayBuffer());
      return Object.assign(CW.defaultDoc('word', baseName), { html: res.html, rawSource: res.rawSource, origExt: ext, origName: name });
    }
    // Modern MS Excel OOXML (standard, macro-enabled & templates)
    if (['xlsx', 'xlsm', 'xltx', 'xltm'].includes(ext)) {
      const res = await parseXlsx(await file.arrayBuffer());
      return Object.assign(CW.defaultDoc('sheet', baseName), { cells: res.cells, styles: {}, rawSource: res.rawSource, origExt: ext, origName: name });
    }
    // OpenOffice / LibreOffice / StarOffice Spreadsheets (ZIP & Flat XML)
    if (['ods', 'ots', 'sxc'].includes(ext)) {
      const res = await parseOds(await file.arrayBuffer());
      return Object.assign(CW.defaultDoc('sheet', baseName), { cells: res.cells, styles: {}, rawSource: res.rawSource, origExt: ext, origName: name });
    }
    if (ext === 'fods') {
      const res = parseOdfSheetXml(await file.text());
      return Object.assign(CW.defaultDoc('sheet', baseName), { cells: res.cells, styles: {}, rawSource: res.rawSource, origExt: ext, origName: name });
    }
    // Spreadsheet Interchange Formats: CSV, TSV, SYLK, DIF
    if (ext === 'csv' || ext === 'tsv') {
      const raw = await file.text();
      return Object.assign(CW.defaultDoc('sheet', baseName), { cells: parseDelimited(raw, ext === 'tsv' ? '\t' : ','), styles: {}, rawSource: raw, origExt: ext, origName: name });
    }
    if (ext === 'slk' || ext === 'sylk') {
      const raw = await file.text();
      return Object.assign(CW.defaultDoc('sheet', baseName), { cells: parseSylk(raw), styles: {}, rawSource: raw, origExt: ext, origName: name });
    }
    if (ext === 'dif') {
      const raw = await file.text();
      return Object.assign(CW.defaultDoc('sheet', baseName), { cells: parseDif(raw), styles: {}, rawSource: raw, origExt: ext, origName: name });
    }
    // Legacy Binary Spreadsheets: Excel 97-2003, MS Works, Lotus 1-2-3
    if (['xls', 'xlt', 'wks', 'xlr', 'wk1', 'wk3', 'wk4', '123'].includes(ext)) {
      const rawText = extractLegacyBinaryText(await file.arrayBuffer());
      const cells = {};
      rawText.split(/\r?\n/).filter((x) => x.trim()).slice(0, 140).forEach((line, r) => {
        line.split(/\t| {2,}/).slice(0, 12).forEach((cell, c) => {
          if (cell.trim()) cells[String.fromCharCode(65 + c) + (r + 1)] = cell.trim();
        });
      });
      return Object.assign(CW.defaultDoc('sheet', baseName), { cells, styles: {}, rawSource: rawText, origExt: ext, origName: name });
    }
    // Modern MS PowerPoint OOXML (standard, macro, shows & templates)
    if (['pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm'].includes(ext)) {
      const res = await parsePptx(await file.arrayBuffer());
      return Object.assign(CW.defaultDoc('slides', baseName), { slides: res.slides, activeSlide: 0, rawSource: res.rawSource, origExt: ext, origName: name });
    }
    // OpenOffice / LibreOffice / StarOffice Presentations (ZIP & Flat XML)
    if (['odp', 'otp', 'sxi'].includes(ext)) {
      const res = await parseOdp(await file.arrayBuffer());
      return Object.assign(CW.defaultDoc('slides', baseName), { slides: res.slides, activeSlide: 0, rawSource: res.rawSource, origExt: ext, origName: name });
    }
    if (ext === 'fodp') {
      const res = parseOdfPresXml(await file.text());
      return Object.assign(CW.defaultDoc('slides', baseName), { slides: res.slides, activeSlide: 0, rawSource: res.rawSource, origExt: ext, origName: name });
    }
    // Legacy Binary PowerPoint
    if (['ppt', 'pps', 'pot'].includes(ext)) {
      const rawText = extractLegacyBinaryText(await file.arrayBuffer());
      const chunks = rawText.split(/\n{2,}/).filter((x) => x.trim()).slice(0, 40);
      const slides = chunks.length
        ? chunks.map((ch, i) => {
            const ls = ch.split('\n').filter(Boolean);
            return { title: ls[0] || `Slide ${i + 1}`, subtitle: '', body: ls.slice(1).map((x) => '• ' + x).join('\n'), notes: '' };
          })
        : [{ title: baseName, subtitle: 'Legacy PPT', body: rawText, notes: '' }];
      return Object.assign(CW.defaultDoc('slides', baseName), { slides, activeSlide: 0, rawSource: rawText, origExt: ext, origName: name });
    }
    // OpenOffice / LibreOffice / StarOffice Text (ZIP & Flat XML)
    if (['odt', 'ott', 'sxw'].includes(ext)) {
      const res = await parseOdt(await file.arrayBuffer());
      return Object.assign(CW.defaultDoc('word', baseName), { html: res.html, rawSource: res.rawSource, origExt: ext, origName: name });
    }
    if (ext === 'fodt') {
      const res = parseOdfTextXml(await file.text());
      return Object.assign(CW.defaultDoc('word', baseName), { html: res.html, rawSource: res.rawSource, origExt: ext, origName: name });
    }
    // Rich Text Format — uses shared PluginsCraft CraftDocs.rtfToHtml (with colors, sizes, alignment) + XSS sanitization
    if (ext === 'rtf') {
      const raw = await file.text();
      const rendered = (window.CraftDocs && typeof window.CraftDocs.rtfToHtml === 'function')
        ? window.CraftDocs.rtfToHtml(raw)
        : rtfToHtml(raw);
      return Object.assign(CW.defaultDoc('word', baseName), { html: CW.sanitizeHtml(rendered), rawSource: raw, origExt: 'rtf', origName: name });
    }
    // Windows Write
    if (ext === 'wri') {
      const rawText = parseWri(await file.arrayBuffer());
      return Object.assign(CW.defaultDoc('word', baseName), { html: plainToHtml(rawText), rawSource: rawText, origExt: 'wri', origName: name });
    }
    // Legacy Binary Word / Works / WordPerfect (also detects RTF disguised as .doc!)
    if (['doc', 'dot', 'wps', 'wpd'].includes(ext)) {
      const buf = await file.arrayBuffer();
      const head = new TextDecoder('ascii').decode(new Uint8Array(buf.slice(0, 12)));
      if (/^\{\\rtf/i.test(head)) {
        const raw = new TextDecoder('utf-8').decode(new Uint8Array(buf));
        const rendered = (window.CraftDocs && typeof window.CraftDocs.rtfToHtml === 'function')
          ? window.CraftDocs.rtfToHtml(raw)
          : rtfToHtml(raw);
        return Object.assign(CW.defaultDoc('word', baseName), { html: CW.sanitizeHtml(rendered), rawSource: raw, origExt: 'rtf', origName: name });
      }
      const rawText = extractLegacyBinaryText(buf);
      return Object.assign(CW.defaultDoc('word', baseName), { html: plainToHtml(rawText), rawSource: rawText, origExt: ext, origName: name });
    }
    // Web / MHTML / AbiWord / FictionBook / XML (always sanitized before rendering)
    if (ext === 'html' || ext === 'htm') {
      const raw = await file.text();
      const m = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(raw);
      return Object.assign(CW.defaultDoc('word', baseName), { html: CW.sanitizeHtml(m ? m[1] : raw), rawSource: raw, origExt: ext, origName: name });
    }
    if (ext === 'mht' || ext === 'mhtml') {
      const raw = await file.text();
      return Object.assign(CW.defaultDoc('word', baseName), { html: CW.sanitizeHtml(parseMhtml(raw)), rawSource: raw, origExt: ext, origName: name });
    }
    if (['abw', 'fb2', 'xml'].includes(ext)) {
      const raw = await file.text();
      return Object.assign(CW.defaultDoc('word', baseName), { html: parseXmlDoc(raw), rawSource: raw, origExt: ext, origName: name });
    }
    // Markdown & Structured Text Formats
    if (['md', 'markdown', 'rst', 'adoc', 'org'].includes(ext)) {
      const raw = await file.text();
      return Object.assign(CW.defaultDoc('word', baseName), { html: mdToHtml(raw), rawSource: raw, origExt: ext, origName: name });
    }
    if (['txt', 'tex', 'log', 'ini', 'cfg', 'yaml', 'yml', 'toml'].includes(ext)) {
      const raw = await file.text();
      return Object.assign(CW.defaultDoc('word', baseName), { html: plainToHtml(raw), rawSource: raw, origExt: ext, origName: name });
    }
    return null;
  }

  window.CraftWorksImport = { importFile, rtfToHtml, parseWri, extractLegacyBinaryText, parseDocx, parseXlsx, parsePptx, mdToHtml, plainToHtml };
})();

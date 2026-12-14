/* CraftWorks Module: Document Viewer for PDF & EPUB (100% Offline, Zero External Dependencies)
   - Native browser PDF viewer with full-bleed stage, zoom & print
   - Built-in pure-JS EPUB ZIP unpacker (uses native DecompressionStream('deflate-raw')),
     OPF spine/TOC parser, inline image resolver, chapter navigation & reader themes (Paper/Sepia/Night) */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  /* --- Minimal Pure-JS ZIP Reader (supports Stored=0 and Deflate=8 via DecompressionStream) --- */
  async function unzipEntries(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    const dec = new TextDecoder('utf-8');

    // Find End of Central Directory (0x06054b50)
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Not a valid ZIP/EPUB archive.');

    const cdCount = view.getUint16(eocd + 10, true);
    let ptr = view.getUint32(eocd + 16, true);
    const files = new Map();

    for (let i = 0; i < cdCount; i++) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const method = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localOff = view.getUint32(ptr + 42, true);
      const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      if (name.endsWith('/')) continue;
      const lNameLen = view.getUint16(localOff + 26, true);
      const lExtraLen = view.getUint16(localOff + 28, true);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

      files.set(name, {
        name,
        async bytes() {
          if (method === 0) return rawSlice;
          if (method === 8) {
            if (typeof DecompressionStream === 'undefined') throw new Error('Browser does not support DecompressionStream.');
            const ds = new DecompressionStream('deflate-raw');
            const stream = new Blob([rawSlice]).stream().pipeThrough(ds);
            return new Uint8Array(await new Response(stream).arrayBuffer());
          }
          throw new Error('Unsupported ZIP compression method: ' + method);
        },
        async text() { return dec.decode(await this.bytes()); },
      });
    }
    return files;
  }

  function resolvePath(baseDir, rel) {
    const clean = String(rel || '').split('#')[0];
    const parts = (baseDir ? baseDir.split('/') : []).concat(clean.split('/'));
    const out = [];
    for (const p of parts) {
      if (!p || p === '.') continue;
      if (p === '..') out.pop();
      else out.push(p);
    }
    return out.join('/');
  }

  async function parseEpub(arrayBuffer) {
    const files = await unzipEntries(arrayBuffer);
    const parser = new DOMParser();

    // 1. META-INF/container.xml -> OPF path
    let opfPath = '';
    const containerEntry = files.get('META-INF/container.xml');
    if (containerEntry) {
      const xml = parser.parseFromString(await containerEntry.text(), 'application/xml');
      const rf = xml.querySelector('rootfile');
      if (rf) opfPath = rf.getAttribute('full-path') || '';
    }
    if (!opfPath) {
      for (const k of files.keys()) if (k.endsWith('.opf')) { opfPath = k; break; }
    }
    if (!opfPath || !files.has(opfPath)) throw new Error('Could not locate OPF manifest inside EPUB.');

    const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';
    const opfXml = parser.parseFromString(await files.get(opfPath).text(), 'application/xml');

    const titleEl = opfXml.querySelector('title') || opfXml.getElementsByTagNameNS('*', 'title')[0];
    const authorEl = opfXml.querySelector('creator') || opfXml.getElementsByTagNameNS('*', 'creator')[0];
    const bookTitle = (titleEl && titleEl.textContent || 'EPUB Book').trim();
    const bookAuthor = (authorEl && authorEl.textContent || '').trim();

    const manifest = new Map();
    opfXml.querySelectorAll('manifest > item').forEach((it) => {
      manifest.set(it.getAttribute('id'), {
        href: resolvePath(opfDir, it.getAttribute('href') || ''),
        type: it.getAttribute('media-type') || '',
      });
    });

    const chapters = [];
    opfXml.querySelectorAll('spine > itemref').forEach((ref, idx) => {
      const m = manifest.get(ref.getAttribute('idref'));
      if (m && files.has(m.href)) {
        chapters.push({
          idx,
          href: m.href,
          label: `Chapter ${idx + 1}`,
        });
      }
    });

    // Try to read chapter titles from NCX or NAV if present
    for (const m of manifest.values()) {
      if (m.href.endsWith('.ncx') && files.has(m.href)) {
        const ncxDir = m.href.includes('/') ? m.href.slice(0, m.href.lastIndexOf('/')) : '';
        const ncxXml = parser.parseFromString(await files.get(m.href).text(), 'application/xml');
        const byHref = new Map();
        ncxXml.querySelectorAll('navPoint').forEach((np) => {
          const lbl = np.querySelector('navLabel > text');
          const c = np.querySelector('content');
          if (lbl && c) byHref.set(resolvePath(ncxDir, c.getAttribute('src') || ''), lbl.textContent.trim());
        });
        chapters.forEach((ch) => { if (byHref.has(ch.href)) ch.label = byHref.get(ch.href); });
        break;
      }
    }

    return { bookTitle, bookAuthor, chapters, files };
  }

  function renderViewer(doc, host) {
    const { mk, markDirty, setStatus, toast, buildRibbon, state } = CW;
    if (!doc.readerTheme) doc.readerTheme = 'paper';
    if (!doc.fontSize) doc.fontSize = 16;

    const wrap = mk('div');
    wrap.style.cssText = 'flex:1;min-height:0;display:grid;grid-template-columns:240px 1fr;overflow:hidden';

    const side = mk('aside');
    side.style.cssText = 'background:var(--cw-surface);border-right:1px solid var(--cw-line);padding:10px;overflow:auto;display:flex;flex-direction:column;gap:6px';

    const stage = mk('div');
    stage.style.cssText = 'flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;align-items:center;padding:14px;background:var(--cw-bg)';

    wrap.append(side, stage);
    host.append(wrap);

    const fileInp = mk('input');
    fileInp.type = 'file';
    fileInp.accept = '.pdf,.epub';
    fileInp.style.display = 'none';
    host.append(fileInp);

    let epubData = null;
    let curChapter = 0;
    let pdfBlobUrl = null;
    let chapterEl = null;

    const THEMES = {
      paper: { bg: '#ffffff', ink: '#18181b' },
      sepia: { bg: '#f6eedc', ink: '#2c2216' },
      night: { bg: '#181c22', ink: '#e2e8f0' },
    };

    function showEmpty() {
      side.textContent = '';
      side.append(mk('div', null, '📚 Document Outline'));
      const note = mk('div', null, 'Open a PDF or EPUB file to view chapters, pages, and reading controls.');
      note.style.cssText = 'font-size:12px;color:var(--cw-muted)';
      side.append(note);

      stage.textContent = '';
      const box = mk('div');
      box.style.cssText = 'margin:auto;text-align:center;padding:36px 28px;border:2px dashed var(--cw-line);border-radius:14px;background:var(--cw-surface);max-width:460px';
      const ico = mk('div', null, '📚'); ico.style.fontSize = '44px';
      const openBtn = mk('button', 'cw-rbig on', '📂 Open PDF or EPUB...');
      openBtn.type = 'button';
      openBtn.style.cssText = 'margin:12px auto 0;padding:8px 16px';
      openBtn.onclick = () => fileInp.click();
      box.append(ico, mk('h3', null, 'PDF & EPUB Document Viewer'), mk('p', null, 'Drop a .pdf or .epub file here or click Open. Runs 100% offline in your browser with built-in EPUB unpacking and native PDF rendering.'), openBtn);
      stage.append(box);
      setStatus('Document Viewer · Ready', 'Supports .PDF & .EPUB');
    }

    function showPdf(url, name) {
      epubData = null;
      doc.kind = 'pdf';
      doc.url = url;
      if (name) {
        doc.title = name;
        const inp = document.getElementById('cwDocName');
        if (inp) inp.value = name;
      }
      side.textContent = '';
      const h = mk('strong', null, '📄 PDF Document');
      const fn = mk('div', null, doc.title || 'Document.pdf');
      fn.style.cssText = 'font-size:12.5px;word-break:break-word;color:var(--cw-muted)';
      const dl = mk('a', 'cw-rsub', '⬇ Download PDF');
      dl.href = url; dl.download = doc.title || 'document.pdf';
      side.append(h, fn, dl);

      stage.textContent = '';
      stage.style.padding = '0';
      const frame = mk('iframe');
      frame.src = url;
      frame.style.cssText = 'width:100%;height:100%;border:0;background:#334155';
      frame.title = doc.title || 'PDF Viewer';
      stage.append(frame);
      setStatus(`PDF Viewer · ${doc.title || 'PDF'}`, 'Native Browser PDF');
    }

    async function showEpubChapter(idx) {
      if (!epubData || !epubData.chapters.length) return;
      curChapter = Math.max(0, Math.min(epubData.chapters.length - 1, idx));
      const ch = epubData.chapters[curChapter];
      const chDir = ch.href.includes('/') ? ch.href.slice(0, ch.href.lastIndexOf('/')) : '';

      // Highlight active chapter in sidebar
      side.querySelectorAll('.cw-rsub').forEach((b, i) => b.classList.toggle('on', i === curChapter));

      const rawHtml = await epubData.files.get(ch.href).text();
      const parsed = new DOMParser().parseFromString(rawHtml, 'text/html');
      // Strip scripts for safety
      parsed.querySelectorAll('script').forEach((s) => s.remove());

      // Resolve inline images from EPUB zip to blob URLs
      const imgs = [...parsed.querySelectorAll('img')];
      for (const im of imgs) {
        const src = im.getAttribute('src') || '';
        const key = resolvePath(chDir, src);
        const entry = epubData.files.get(key);
        if (entry) {
          const b = await entry.bytes();
          im.src = URL.createObjectURL(new Blob([b]));
          im.style.maxWidth = '100%';
          im.style.height = 'auto';
        }
      }

      const th = THEMES[doc.readerTheme] || THEMES.paper;
      stage.textContent = '';
      stage.style.padding = '18px';
      const page = mk('article');
      page.style.cssText = `width:min(780px,100%);background:${th.bg};color:${th.ink};padding:34px 42px;border-radius:8px;border:1px solid var(--cw-line);box-shadow:var(--cw-shadow);font:${doc.fontSize}px/1.7 Georgia,serif;transform-origin:top center`;
      page.style.transform = `scale(${(state.zoom || 100) / 100})`;
      page.innerHTML = CW.sanitizeHtml(parsed.body ? parsed.body.innerHTML : rawHtml);
      chapterEl = page;

      const nav = mk('div');
      nav.style.cssText = 'display:flex;justify-content:space-between;width:min(780px,100%);margin-top:12px';
      const prevB = mk('button', 'cw-rsub', '← Previous Chapter'); prevB.type = 'button'; prevB.disabled = curChapter === 0;
      prevB.onclick = () => showEpubChapter(curChapter - 1);
      const nextB = mk('button', 'cw-rsub', 'Next Chapter →'); nextB.type = 'button'; nextB.disabled = curChapter >= epubData.chapters.length - 1;
      nextB.onclick = () => showEpubChapter(curChapter + 1);
      nav.append(prevB, nextB);

      stage.append(page, nav);
      stage.scrollTop = 0;
      setStatus(`EPUB · ${epubData.bookTitle} (${curChapter + 1} / ${epubData.chapters.length})`, ch.label);
    }

    async function loadEpubBuffer(buf, filename) {
      try {
        toast('Unpacking EPUB...');
        epubData = await parseEpub(buf);
        doc.kind = 'epub';
        doc.title = epubData.bookTitle || filename;
        const inp = document.getElementById('cwDocName');
        if (inp) inp.value = doc.title;

        side.textContent = '';
        const h = mk('strong', null, '📖 ' + epubData.bookTitle);
        side.append(h);
        if (epubData.bookAuthor) {
          const au = mk('div', null, 'by ' + epubData.bookAuthor);
          au.style.cssText = 'font-size:12px;color:var(--cw-muted);margin-bottom:6px';
          side.append(au);
        }
        epubData.chapters.forEach((ch, i) => {
          const b = mk('button', 'cw-rsub', `${i + 1}. ${ch.label}`);
          b.type = 'button';
          b.style.width = '100%';
          b.style.overflow = 'hidden';
          b.style.textOverflow = 'ellipsis';
          b.onclick = () => showEpubChapter(i);
          side.append(b);
        });
        await showEpubChapter(0);
        toast(`Opened EPUB (${epubData.chapters.length} chapters)`);
      } catch (err) {
        toast('EPUB error: ' + err.message);
      }
    }

    async function handleFile(file) {
      if (!file) return;
      const low = (file.name || '').toLowerCase();
      if (low.endsWith('.pdf') || file.type === 'application/pdf') {
        if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
        pdfBlobUrl = URL.createObjectURL(file);
        showPdf(pdfBlobUrl, file.name);
      } else if (low.endsWith('.epub')) {
        const buf = await file.arrayBuffer();
        await loadEpubBuffer(buf, file.name);
      } else {
        toast('Select a .PDF or .EPUB file');
      }
    }

    fileInp.onchange = () => { if (fileInp.files && fileInp.files[0]) handleFile(fileInp.files[0]); fileInp.value = ''; };
    wrap.addEventListener('dragover', (e) => e.preventDefault());
    wrap.addEventListener('drop', (e) => {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
    });

    buildRibbon([
      {
        label: 'Document',
        items: [
          { big: true, icon: '📂', label: 'Open', onClick: () => fileInp.click() },
          { stack: [
            { icon: '🖨', label: 'Print', onClick: () => window.print() },
            { icon: '◀', label: 'Prev Chapter', onClick: () => epubData && showEpubChapter(curChapter - 1) },
            { icon: '▶', label: 'Next Chapter', onClick: () => epubData && showEpubChapter(curChapter + 1) },
          ] },
        ],
      },
      {
        label: 'EPUB Reader',
        items: [
          { big: true, icon: 'A+', label: 'Larger', onClick: () => { doc.fontSize = Math.min(28, (doc.fontSize || 16) + 2); markDirty(); if (epubData) showEpubChapter(curChapter); } },
          { stack: [
            { icon: 'A−', label: 'Smaller Text', onClick: () => { doc.fontSize = Math.max(12, (doc.fontSize || 16) - 2); markDirty(); if (epubData) showEpubChapter(curChapter); } },
            { icon: '📄', label: 'Paper / Sepia', onClick: () => { doc.readerTheme = doc.readerTheme === 'sepia' ? 'paper' : 'sepia'; markDirty(); if (epubData) showEpubChapter(curChapter); } },
            { icon: '🌙', label: 'Night Mode', onClick: () => { doc.readerTheme = doc.readerTheme === 'night' ? 'paper' : 'night'; markDirty(); if (epubData) showEpubChapter(curChapter); } },
          ] },
        ],
      },
    ]);

    if (doc.url && doc.kind === 'pdf') showPdf(doc.url, doc.title);
    else showEmpty();

    return {
      onZoom(z) { if (chapterEl) chapterEl.style.transform = `scale(${z / 100})`; },
      loadFile: handleFile,
    };
  }

  CW.registerModule('viewer', renderViewer);
})();

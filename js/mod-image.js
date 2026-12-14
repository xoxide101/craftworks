/* CraftWorks Module: Image Viewer & Quick Editor (Rotate, Flip, Filters, Zoom, Pan, PNG/JPG/WebP Export) */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  function renderImage(doc, host) {
    const { mk, markDirty, setStatus, toast, buildRibbon, state } = CW;
    if (doc.rot == null) doc.rot = 0;
    if (doc.flipH == null) doc.flipH = false;
    if (doc.flipV == null) doc.flipV = false;
    if (doc.bright == null) doc.bright = 100;
    if (doc.contrast == null) doc.contrast = 100;
    if (!doc.filter) doc.filter = 'none';
    if (doc.checker == null) doc.checker = true;

    const wrap = mk('div');
    wrap.style.cssText = 'flex:1;min-height:0;overflow:auto;display:flex;align-items:center;justify-content:center;padding:20px;position:relative;user-select:none';
    const setBg = () => {
      wrap.style.background = doc.checker
        ? 'repeating-conic-gradient(#cbd5e1 0% 25%, #f8fafc 0% 50%) 50% / 20px 20px'
        : 'var(--cw-bg)';
    };
    setBg();

    const emptyBox = mk('div');
    emptyBox.style.cssText = 'text-align:center;padding:36px 28px;border:2px dashed var(--cw-line);border-radius:14px;background:var(--cw-surface);max-width:440px';
    const emptyIco = mk('div', null, '🖼️');
    emptyIco.style.fontSize = '42px';
    emptyBox.append(
      emptyIco,
      mk('h3', null, 'Drop an Image Here, Paste (Ctrl+V), or Click Open'),
      mk('p', null, 'Supports PNG, JPG, WebP, GIF, SVG, BMP & ICO. Rotate, flip, adjust brightness/contrast, and export offline.'),
    );
    const pickBtn = mk('button', 'cw-rbig on', '📂 Open Image...');
    pickBtn.type = 'button';
    pickBtn.style.cssText = 'margin:10px auto 0;padding:8px 16px';
    emptyBox.append(pickBtn);

    const imgEl = mk('img');
    imgEl.style.cssText = 'max-width:92%;max-height:82vh;object-fit:contain;box-shadow:var(--cw-shadow);transition:transform .12s ease;display:none';
    imgEl.alt = doc.title || 'Image';

    const fileInp = mk('input');
    fileInp.type = 'file';
    fileInp.accept = 'image/*';
    fileInp.style.display = 'none';
    pickBtn.onclick = () => fileInp.click();

    wrap.append(emptyBox, imgEl, fileInp);
    host.append(wrap);

    function applyVisual() {
      const z = (state.zoom || 100) / 100;
      const sx = doc.flipH ? -1 : 1;
      const sy = doc.flipV ? -1 : 1;
      imgEl.style.transform = `scale(${z}) rotate(${doc.rot}deg) scale(${sx}, ${sy})`;
      const fExtra = doc.filter === 'gray' ? ' grayscale(1)' : doc.filter === 'sepia' ? ' sepia(0.85)' : doc.filter === 'invert' ? ' invert(1)' : '';
      imgEl.style.filter = `brightness(${doc.bright}%) contrast(${doc.contrast}%)${fExtra}`;
      if (doc.src) {
        imgEl.style.display = 'block';
        emptyBox.style.display = 'none';
        const dim = imgEl.naturalWidth ? `${imgEl.naturalWidth} × ${imgEl.naturalHeight} px` : 'Loading...';
        setStatus(`Image Viewer · ${dim} · ${doc.rot}°`, `Brightness ${doc.bright}% · Contrast ${doc.contrast}%`);
      } else {
        imgEl.style.display = 'none';
        emptyBox.style.display = 'block';
        setStatus('Image Viewer · No image loaded', 'Drop, paste, or click Open');
      }
    }

    function loadSrc(src, name) {
      doc.src = src;
      if (name) {
        doc.title = name;
        const inp = document.getElementById('cwDocName');
        if (inp) inp.value = name;
      }
      imgEl.onload = applyVisual;
      imgEl.src = src;
      markDirty();
      applyVisual();
    }

    function handleFile(file) {
      if (!file || !file.type.startsWith('image/')) { toast('Please pick an image file'); return; }
      const r = new FileReader();
      r.onload = () => loadSrc(String(r.result), file.name);
      r.readAsDataURL(file);
    }

    fileInp.onchange = () => { if (fileInp.files && fileInp.files[0]) handleFile(fileInp.files[0]); fileInp.value = ''; };
    wrap.addEventListener('dragover', (e) => { e.preventDefault(); });
    wrap.addEventListener('drop', (e) => {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
    });

    const onPaste = (e) => {
      if (state.activeMod !== 'image') return;
      const items = (e.clipboardData && e.clipboardData.items) || [];
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) { handleFile(it.getAsFile()); break; }
      }
    };
    document.addEventListener('paste', onPaste);

    function exportImage(fmt) {
      if (!doc.src || !imgEl.naturalWidth) { toast('Load an image first'); return; }
      const rot90 = Math.abs(doc.rot % 180) === 90;
      const w = rot90 ? imgEl.naturalHeight : imgEl.naturalWidth;
      const h = rot90 ? imgEl.naturalWidth : imgEl.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      const fExtra = doc.filter === 'gray' ? ' grayscale(1)' : doc.filter === 'sepia' ? ' sepia(0.85)' : doc.filter === 'invert' ? ' invert(1)' : '';
      ctx.filter = `brightness(${doc.bright}%) contrast(${doc.contrast}%)${fExtra}`;
      ctx.translate(w / 2, h / 2);
      ctx.rotate((doc.rot * Math.PI) / 180);
      ctx.scale(doc.flipH ? -1 : 1, doc.flipV ? -1 : 1);
      ctx.drawImage(imgEl, -imgEl.naturalWidth / 2, -imgEl.naturalHeight / 2);
      const mime = fmt === 'jpg' ? 'image/jpeg' : fmt === 'webp' ? 'image/webp' : 'image/png';
      c.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (doc.title || 'image').replace(/\.[^.]+$/, '') + '.' + fmt;
        document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
        toast(`Exported ${fmt.toUpperCase()}`);
      }, mime, 0.92);
    }

    const filterSel = mk('select', 'cw-rsel');
    [['none', 'Color: Normal'], ['gray', 'Grayscale'], ['sepia', 'Sepia'], ['invert', 'Invert']].forEach(([v, l]) => {
      const o = mk('option', null, l); o.value = v; if (v === doc.filter) o.selected = true; filterSel.append(o);
    });
    filterSel.onchange = () => { doc.filter = filterSel.value; markDirty(); applyVisual(); };

    const bRange = mk('input'); bRange.type = 'range'; bRange.min = '40'; bRange.max = '180'; bRange.value = String(doc.bright); bRange.style.width = '74px'; bRange.title = 'Brightness';
    bRange.oninput = () => { doc.bright = Number(bRange.value); applyVisual(); };
    const cRange = mk('input'); cRange.type = 'range'; cRange.min = '40'; cRange.max = '180'; cRange.value = String(doc.contrast); cRange.style.width = '74px'; cRange.title = 'Contrast';
    cRange.oninput = () => { doc.contrast = Number(cRange.value); applyVisual(); };
    const bRow = mk('div', 'cw-rrow'); bRow.append(mk('span', null, '☀'), bRange);
    const cRow = mk('div', 'cw-rrow'); cRow.append(mk('span', null, '◐'), cRange);

    buildRibbon([
      {
        label: 'Image',
        items: [
          { big: true, icon: '📂', label: 'Open', onClick: () => fileInp.click() },
          { stack: [
            { icon: '▦', label: 'Checker BG', onClick: () => { doc.checker = !doc.checker; setBg(); } },
            { icon: '↺', label: 'Reset Edits', onClick: () => { doc.rot = 0; doc.flipH = false; doc.flipV = false; doc.bright = 100; doc.contrast = 100; doc.filter = 'none'; bRange.value = '100'; cRange.value = '100'; filterSel.value = 'none'; applyVisual(); } },
            { icon: '🖨', label: 'Print Image', onClick: () => window.print() },
          ] },
        ],
      },
      {
        label: 'Transform',
        items: [
          { big: true, icon: '↻', label: 'Rotate 90°', onClick: () => { doc.rot = (doc.rot + 90) % 360; markDirty(); applyVisual(); } },
          { stack: [
            { icon: '↺', label: 'Rotate −90°', onClick: () => { doc.rot = (doc.rot + 270) % 360; markDirty(); applyVisual(); } },
            { icon: '⇄', label: 'Flip Horiz', onClick: () => { doc.flipH = !doc.flipH; markDirty(); applyVisual(); } },
            { icon: '⇅', label: 'Flip Vert', onClick: () => { doc.flipV = !doc.flipV; markDirty(); applyVisual(); } },
          ] },
        ],
      },
      {
        label: 'Adjust',
        items: [{ stack: [{ el: bRow }, { el: cRow }, { el: filterSel }] }],
      },
      {
        label: 'Export',
        items: [
          { big: true, icon: '⬇', label: 'Save PNG', onClick: () => exportImage('png') },
          { stack: [
            { icon: '🖼', label: 'Export JPG', onClick: () => exportImage('jpg') },
            { icon: '🖼', label: 'Export WebP', onClick: () => exportImage('webp') },
          ] },
        ],
      },
    ]);

    if (doc.src) loadSrc(doc.src);
    else applyVisual();

    return {
      onZoom() { applyVisual(); },
      loadFile: handleFile,
    };
  }

  CW.registerModule('image', renderImage);
})();

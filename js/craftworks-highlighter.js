/* CraftWorks Inline Document Layer & Pin Callout System (js/craftworks-highlighter.js)
   Everything renders as a live object/layer inside the document — ZERO popups or browser prompt() dialogs!
   - Highlight Layer sits directly over the document with inline editable callout tags
   - Docked Layers & Pins panel sits side-by-side inside the workspace grid (never a floating popup)
   - Toggleable Layer Visibility (👁 Show/Hide), multiple callout pins per document & session, cw:pin sync */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  const COLORS = [
    { id: 'yellow', hex: '#facc15', fill: 'rgba(250,204,21,0.28)' },
    { id: 'green', hex: '#4ade80', fill: 'rgba(74,222,128,0.28)' },
    { id: 'blue', hex: '#60a5fa', fill: 'rgba(96,165,250,0.28)' },
    { id: 'pink', hex: '#f472b6', fill: 'rgba(244,114,182,0.28)' },
    { id: 'orange', hex: '#fb923c', fill: 'rgba(251,146,60,0.28)' },
  ];

  let active = false;
  let tool = 'region'; // 'region' | 'text'
  let colorIdx = 0;
  let dockOpen = false;
  let layerVisible = true;
  let hlBarEl = null;
  let layerEl = null;

  function ensurePins(doc) {
    if (!doc) return [];
    if (!Array.isArray(doc.pins)) doc.pins = [];
    return doc.pins;
  }

  function nextPinNum(doc) {
    const pins = ensurePins(doc);
    let max = 0;
    pins.forEach((p) => {
      const m = /^P(\d+)$/.exec(String(p.shortId || ''));
      if (m) max = Math.max(max, Number(m[1]));
    });
    return max + 1;
  }

  function emitPin(action, pin, doc) {
    const { state } = CW;
    CW.postToParent({
      type: 'cw:pin',
      action,
      pin,
      pins: ensurePins(doc),
      docId: doc ? doc.id : null,
      sessionId: state.sessionId,
    });
  }

  function updateBadge() {
    const doc = CW.getActiveDoc();
    const cnt = document.getElementById('cwPinsCount');
    if (cnt) cnt.textContent = String(doc ? ensurePins(doc).length : 0);
    const btn = document.getElementById('cwHighlightBtn');
    if (btn) btn.classList.toggle('on', active);
  }

  function addPin(doc, partial) {
    const { state, markDirty, toast } = CW;
    const num = nextPinNum(doc);
    const shortId = 'P' + num;
    const docShort = String(doc.id || 'DOC').replace(/^cw-/, '').slice(0, 6).toUpperCase();
    const pin = Object.assign({
      shortId,
      fullId: `${docShort}-${state.sessionId}-${shortId}`,
      sessionId: state.sessionId,
      docId: doc.id,
      mod: state.activeMod,
      color: COLORS[colorIdx].hex,
      fill: COLORS[colorIdx].fill,
      kind: 'region',
      quote: '',
      note: '',
      rect: null,
      visible: true,
      createdAt: Date.now(),
    }, partial);
    ensurePins(doc).push(pin);
    markDirty();
    updateBadge();
    renderLayer();
    if (dockOpen) renderDock();
    emitPin('add', pin, doc);
    toast(`📌 Layer object ${pin.shortId} added (${pin.fullId})`);
    return pin;
  }

  function flashPin(shortId) {
    const box = layerEl && layerEl.querySelector(`.cw-hl-box[data-pin="${shortId}"]`);
    if (box) {
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      box.classList.add('flash');
      setTimeout(() => box.classList.remove('flash'), 1200);
      return;
    }
    const inline = document.querySelector(`.cw-inline-pin[data-pin="${shortId}"]`);
    if (inline) inline.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderBar() {
    if (hlBarEl) { hlBarEl.remove(); hlBarEl = null; }
    if (!active) return;
    const { mk, state } = CW;
    const bar = mk('div', 'cw-hl-bar');
    bar.append(mk('strong', null, '🖍 Highlight Layer:'));

    const mkTool = (id, lbl) => {
      const b = mk('button', 'cw-rsub' + (tool === id ? ' on' : ''), lbl);
      b.type = 'button';
      b.onclick = () => { tool = id; renderBar(); renderLayer(); };
      return b;
    };
    bar.append(
      mkTool('region', '▭ Area Object'),
      mkTool('text', '📝 Text Highlight'),
    );

    COLORS.forEach((c, idx) => {
      const sw = mk('button', 'cw-hl-swatch' + (idx === colorIdx ? ' active' : ''));
      sw.type = 'button';
      sw.style.background = c.hex;
      sw.title = c.id;
      sw.onclick = () => { colorIdx = idx; renderBar(); };
      bar.append(sw);
    });

    const visBtn = mk('button', 'cw-rsub' + (layerVisible ? ' on' : ''), layerVisible ? '👁 Layer On' : '🙈 Layer Off');
    visBtn.type = 'button';
    visBtn.onclick = () => { layerVisible = !layerVisible; renderBar(); renderLayer(); };
    bar.append(visBtn);

    const tip = mk('span', null, tool === 'region'
      ? `Drag anywhere on document to place a live callout layer · ${state.sessionId}`
      : `Select text to highlight inline · ${state.sessionId}`);
    tip.style.marginLeft = 'auto';
    tip.style.opacity = '0.85';

    const done = mk('button', 'cw-rsub', '✕ Done');
    done.type = 'button';
    done.onclick = () => setActive(false);

    bar.append(tip, done);
    const stage = document.getElementById('cwStageRow');
    if (stage && stage.parentNode) stage.parentNode.insertBefore(bar, stage);
    hlBarEl = bar;
  }

  function renderLayer() {
    const ws = document.getElementById('cwWorkspace');
    if (!ws) return;
    if (layerEl) { layerEl.remove(); layerEl = null; }
    const doc = CW.getActiveDoc();
    if (!doc || CW.state.activeMod === 'hub') return;

    const { mk, markDirty } = CW;
    const layer = mk('div', 'cw-hl-layer' + (active && tool === 'region' ? ' drawing' : ''));
    layer.style.display = layerVisible ? 'block' : 'none';
    layerEl = layer;

    ensurePins(doc)
      .filter((p) => p.kind === 'region' && p.rect && p.mod === CW.state.activeMod && p.visible !== false)
      .forEach((p) => {
        const box = mk('div', 'cw-hl-box');
        box.dataset.pin = p.shortId;
        box.style.left = p.rect.x + '%';
        box.style.top = p.rect.y + '%';
        box.style.width = p.rect.w + '%';
        box.style.height = p.rect.h + '%';
        box.style.borderColor = p.color;
        box.style.background = p.fill;

        // Inline editable label right on the document object (no popup!)
        const tag = mk('span', 'cw-pin-tag');
        tag.style.background = p.color;
        tag.append(mk('span', null, `📌 ${p.shortId}`));
        const inlineNote = mk('input', 'cw-pin-inline-edit');
        inlineNote.type = 'text';
        inlineNote.value = p.note || '';
        inlineNote.placeholder = 'note...';
        inlineNote.onclick = (e) => e.stopPropagation();
        inlineNote.onmousedown = (e) => e.stopPropagation();
        inlineNote.oninput = () => {
          p.note = inlineNote.value;
          markDirty();
          if (dockOpen) renderDock();
          emitPin('update', p, doc);
        };
        tag.append(inlineNote);
        box.append(tag);
        box.title = `${p.fullId} — click to select in Layers panel`;
        box.onclick = (e) => {
          e.stopPropagation();
          emitPin('select', p, doc);
          openDrawer(true);
        };
        layer.append(box);
      });

    // Drag-to-place highlight layer object (zero prompt() popups!)
    if (active && tool === 'region') {
      let startX = 0, startY = 0, draft = null;
      layer.addEventListener('mousedown', (e) => {
        if (e.target !== layer) return;
        const r = layer.getBoundingClientRect();
        startX = ((e.clientX - r.left) / r.width) * 100;
        startY = ((e.clientY - r.top) / r.height) * 100;
        draft = mk('div', 'cw-hl-box');
        draft.style.borderColor = COLORS[colorIdx].hex;
        draft.style.background = COLORS[colorIdx].fill;
        draft.style.left = startX + '%';
        draft.style.top = startY + '%';
        draft.style.width = '1%';
        draft.style.height = '1%';
        layer.append(draft);

        const onMove = (ev) => {
          const cx = ((ev.clientX - r.left) / r.width) * 100;
          const cy = ((ev.clientY - r.top) / r.height) * 100;
          draft.style.left = Math.min(startX, cx) + '%';
          draft.style.top = Math.min(startY, cy) + '%';
          draft.style.width = Math.max(2, Math.abs(cx - startX)) + '%';
          draft.style.height = Math.max(2, Math.abs(cy - startY)) + '%';
        };
        const onUp = (ev) => {
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
          const cx = ((ev.clientX - r.left) / r.width) * 100;
          const cy = ((ev.clientY - r.top) / r.height) * 100;
          const rect = {
            x: Math.round(Math.min(startX, cx) * 10) / 10,
            y: Math.round(Math.min(startY, cy) * 10) / 10,
            w: Math.round(Math.max(5, Math.abs(cx - startX)) * 10) / 10,
            h: Math.round(Math.max(4, Math.abs(cy - startY)) * 10) / 10,
          };
          if (draft) draft.remove();
          const newPin = addPin(doc, { kind: 'region', rect, note: '' });
          // Focus inline label right on the new document object
          const inp = layerEl && layerEl.querySelector(`.cw-hl-box[data-pin="${newPin.shortId}"] .cw-pin-inline-edit`);
          if (inp) inp.focus();
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });
    }

    ws.append(layer);
  }

  function computeTextAnchor(ws, range) {
    try {
      const container = ws.querySelector('.cw-paper, .cw-slide-canvas, .cw-np-ed') || ws;
      const blocks = Array.from(container.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, td, th, div.cw-slide-title, div.cw-slide-sub, div.cw-slide-body'));
      let node = range.startContainer;
      if (node && node.nodeType === 3) node = node.parentElement;
      const blockEl = node && node.closest ? node.closest('p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, td, th, div.cw-slide-title, div.cw-slide-sub, div.cw-slide-body') : null;
      const blockIdx = blockEl ? Math.max(0, blocks.indexOf(blockEl)) : 0;
      const rootEl = blockEl || container;
      const preRange = document.createRange();
      preRange.selectNodeContents(rootEl);
      preRange.setEnd(range.startContainer, range.startOffset);
      const start = preRange.toString().length;
      const end = start + range.toString().length;
      return { block: blockIdx, start, end };
    } catch {
      return null;
    }
  }

  document.addEventListener('mouseup', () => {
    if (!active || tool !== 'text') return;
    const ws = document.getElementById('cwWorkspace');
    const doc = CW.getActiveDoc();
    if (!ws || !doc) return;
    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const quote = sel.toString().trim();
    if (!quote) return;
    const range = sel.getRangeAt(0);
    if (!ws.contains(range.commonAncestorContainer)) return;

    const anchor = computeTextAnchor(ws, range);
    const pin = addPin(doc, { kind: 'text', quote: quote.slice(0, 220), anchor });
    try {
      const span = document.createElement('mark');
      span.className = 'cw-inline-hl';
      span.style.background = pin.fill;
      span.style.borderBottom = `2px solid ${pin.color}`;
      span.dataset.pin = pin.shortId;
      range.surroundContents(span);
      const badge = document.createElement('sup');
      badge.className = 'cw-inline-pin';
      badge.style.background = pin.color;
      badge.dataset.pin = pin.shortId;
      badge.textContent = pin.shortId;
      badge.title = pin.fullId;
      badge.onclick = () => openDrawer(true);
      span.after(badge);
      sel.removeAllRanges();
      const paper = ws.querySelector('.cw-paper');
      if (paper && doc.mod === 'word') doc.html = paper.innerHTML;
    } catch {
      sel.removeAllRanges();
    }
  });

  function renderDock() {
    const dock = document.getElementById('cwLayersDock');
    if (!dock) return;
    dock.textContent = '';
    if (!dockOpen) { dock.style.display = 'none'; return; }
    dock.style.display = 'flex';

    const { mk, state, markDirty, toast, downloadFile } = CW;
    const doc = CW.getActiveDoc();
    const pins = ensurePins(doc);

    const head = mk('div', 'cw-pins-head');
    const hLeft = mk('div');
    hLeft.append(
      mk('strong', null, `📑 Document Layers (${pins.length})`),
      mk('div', null, `Session: ${state.sessionId}`),
    );
    hLeft.lastChild.style.cssText = 'font-size:11px;color:var(--cw-muted);font-family:ui-monospace,Consolas,monospace';
    const closeB = mk('button', 'cw-rsub', '✕');
    closeB.type = 'button';
    closeB.onclick = () => openDrawer(false);
    head.append(hLeft, closeB);

    const body = mk('div', 'cw-pins-body');
    if (!pins.length) {
      const empty = mk('div', null, 'No highlight layer objects yet. Click 🖍 Highlight in the top bar and drag on the document to place inline callout objects (P1, P2, ...).');
      empty.style.cssText = 'font-size:12px;color:var(--cw-muted);padding:10px';
      body.append(empty);
    } else {
      pins.forEach((p, idx) => {
        const card = mk('div', 'cw-pin-card');
        const ch = mk('div', 'cw-pin-card-head');
        const idPill = mk('span', 'cw-pin-id', `📌 ${p.shortId}`);
        idPill.style.background = p.color;
        const visB = mk('button', 'cw-rsub', p.visible === false ? '🙈' : '👁');
        visB.type = 'button'; visB.title = 'Toggle object visibility';
        visB.onclick = () => { p.visible = p.visible === false; markDirty(); renderLayer(); renderDock(); };
        const fullTxt = mk('span', null, p.fullId);
        fullTxt.style.cssText = 'font:600 10px ui-monospace,Consolas,monospace;color:var(--cw-muted);overflow:hidden;text-overflow:ellipsis;flex:1';
        const del = mk('button', 'cw-rsub', '🗑');
        del.type = 'button'; del.title = 'Remove layer object';
        del.onclick = () => {
          pins.splice(idx, 1); markDirty(); updateBadge(); renderLayer(); renderDock(); emitPin('delete', p, doc);
        };
        ch.append(idPill, fullTxt, visB, del);
        card.append(ch);

        if (p.quote) card.append(mk('div', 'cw-pin-quote', `“${p.quote}”`));
        else if (p.rect) card.append(mk('div', 'cw-pin-quote', `Layer Object (${p.rect.x}%, ${p.rect.y}%) · ${p.rect.w}%×${p.rect.h}%`));

        const noteInp = mk('textarea', 'cw-pin-note');
        noteInp.rows = 2;
        noteInp.placeholder = 'Callout note...';
        noteInp.value = p.note || '';
        noteInp.oninput = () => { p.note = noteInp.value; markDirty(); renderLayer(); emitPin('update', p, doc); };
        card.append(noteInp);

        const acts = mk('div', 'cw-rrow');
        const jumpB = mk('button', 'cw-rsub', '🎯 Locate'); jumpB.type = 'button'; jumpB.onclick = () => { flashPin(p.shortId); emitPin('select', p, doc); };
        const copyB = mk('button', 'cw-rsub', '📋 ID'); copyB.type = 'button'; copyB.onclick = () => navigator.clipboard && navigator.clipboard.writeText(p.fullId).then(() => toast('Copied ' + p.fullId));
        acts.append(jumpB, copyB);
        card.append(acts);
        body.append(card);
      });
    }

    const foot = mk('div', 'cw-pins-head');
    const expB = mk('button', 'cw-rsub', '⬇ JSON'); expB.type = 'button';
    expB.onclick = () => downloadFile((doc ? doc.title : 'doc') + '-layers.json', JSON.stringify({ sessionId: state.sessionId, docId: doc && doc.id, pins }, null, 2), 'application/json');
    const hlNow = mk('button', 'cw-rsub on', active ? '🖍 Active' : '🖍 Add Layer'); hlNow.type = 'button';
    hlNow.onclick = () => { setActive(!active); renderDock(); };
    foot.append(expB, hlNow);

    dock.append(head, body, foot);
  }

  function setActive(on) {
    active = Boolean(on);
    updateBadge();
    renderBar();
    renderLayer();
  }

  function openDrawer(on) {
    dockOpen = Boolean(on);
    renderDock();
  }

  function refresh() {
    updateBadge();
    renderBar();
    renderLayer();
    if (dockOpen) renderDock();
  }

  window.CraftWorksHighlighter = { setActive, toggle: () => setActive(!active), openDrawer, toggleDrawer: () => openDrawer(!dockOpen), refresh, addPin, flashPin };
})();

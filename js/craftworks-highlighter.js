/* CraftWorks Universal Highlighter & Pin Callout System (js/craftworks-highlighter.js)
   Works across ALL 7 modules (Word, Spreadsheet, Graphs, Notepad, Slides, Image, PDF/EPUB)
   in BOTH View Mode and Edit Mode:
   - Text Highlight: select any text to highlight & auto-assign a Pin ID (#P1, #P2, ...)
   - Region Pin: click/drag a highlight callout box over any chart, image, slide, sheet, or page
   - Tracks multiple callouts per document & session, persists in doc.pins, and emits cw:pin to host apps */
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
  let drawerOpen = false;
  let hlBarEl = null;
  let layerEl = null;
  let drawerEl = null;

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
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({
        type: 'cw:pin',
        action,
        pin,
        pins: ensurePins(doc),
        docId: doc ? doc.id : null,
        sessionId: state.sessionId,
      }, '*');
    }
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
      createdAt: Date.now(),
    }, partial);
    ensurePins(doc).push(pin);
    markDirty();
    updateBadge();
    renderLayer();
    if (drawerOpen) renderDrawer();
    emitPin('add', pin, doc);
    toast(`📌 Highlighted & pinned as ${pin.shortId} (${pin.fullId})`);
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
    if (inline) {
      inline.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function renderBar() {
    if (hlBarEl) { hlBarEl.remove(); hlBarEl = null; }
    if (!active) return;
    const { mk, state } = CW;
    const bar = mk('div', 'cw-hl-bar');
    bar.append(mk('strong', null, '🖍 Highlighter Mode:'));

    const mkTool = (id, lbl) => {
      const b = mk('button', 'cw-rsub' + (tool === id ? ' on' : ''), lbl);
      b.type = 'button';
      b.onclick = () => {
        tool = id;
        renderBar();
        renderLayer();
      };
      return b;
    };
    bar.append(
      mkTool('region', '▭ Drag Area Pin'),
      mkTool('text', '📝 Select Text Pin'),
    );

    COLORS.forEach((c, idx) => {
      const sw = mk('button', 'cw-hl-swatch' + (idx === colorIdx ? ' active' : ''));
      sw.type = 'button';
      sw.style.background = c.hex;
      sw.title = c.id;
      sw.onclick = () => { colorIdx = idx; renderBar(); };
      bar.append(sw);
    });

    const tip = mk('span', null, tool === 'region'
      ? `Click or drag anywhere on the document to pin a callout · Session ${state.sessionId}`
      : `Select any text on the page to highlight & pin it · Session ${state.sessionId}`);
    tip.style.marginLeft = 'auto';
    tip.style.opacity = '0.85';

    const done = mk('button', 'cw-rsub', '✕ Exit');
    done.type = 'button';
    done.onclick = () => setActive(false);

    bar.append(tip, done);
    const ws = document.getElementById('cwWorkspace');
    if (ws && ws.parentNode) ws.parentNode.insertBefore(bar, ws);
    hlBarEl = bar;
  }

  function renderLayer() {
    const ws = document.getElementById('cwWorkspace');
    if (!ws) return;
    if (layerEl) { layerEl.remove(); layerEl = null; }
    const doc = CW.getActiveDoc();
    if (!doc || CW.state.activeMod === 'hub') return;

    const { mk } = CW;
    const layer = mk('div', 'cw-hl-layer' + (active && tool === 'region' ? ' drawing' : ''));
    layerEl = layer;

    // Render all saved region pins for this doc/module
    ensurePins(doc)
      .filter((p) => p.kind === 'region' && p.rect && p.mod === CW.state.activeMod)
      .forEach((p) => {
        const box = mk('div', 'cw-hl-box');
        box.dataset.pin = p.shortId;
        box.style.left = p.rect.x + '%';
        box.style.top = p.rect.y + '%';
        box.style.width = p.rect.w + '%';
        box.style.height = p.rect.h + '%';
        box.style.borderColor = p.color;
        box.style.background = p.fill;
        const tag = mk('span', 'cw-pin-tag', `📌 ${p.shortId}${p.note ? ' · ' + p.note.slice(0, 18) : ''}`);
        tag.style.background = p.color;
        box.append(tag);
        box.title = `${p.fullId}${p.note ? '\n' + p.note : '\nClick to open Pins drawer'}`;
        box.onclick = (e) => {
          e.stopPropagation();
          emitPin('select', p, doc);
          openDrawer(true);
        };
        layer.append(box);
      });

    // Drag-to-highlight region handler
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
          const w = Math.max(4, Math.abs(cx - startX));
          const h = Math.max(4, Math.abs(cy - startY));
          const rect = {
            x: Math.round(Math.min(startX, cx) * 10) / 10,
            y: Math.round(Math.min(startY, cy) * 10) / 10,
            w: Math.round(w * 10) / 10,
            h: Math.round(h * 10) / 10,
          };
          if (draft) draft.remove();
          const note = prompt('Optional callout note for this highlighted section (leave blank for none):', '');
          if (note === null) return;
          addPin(doc, { kind: 'region', rect, note: note.trim() });
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });
    }

    ws.append(layer);
  }

  // Text selection highlight handler (works in Word, Notepad Preview, Slides, EPUB)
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

    const pin = addPin(doc, { kind: 'text', quote: quote.slice(0, 220) });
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
      // Persist inline HTML highlight if we're in Word mode
      const paper = ws.querySelector('.cw-paper');
      if (paper && doc.mod === 'word') doc.html = paper.innerHTML;
    } catch {
      // Multi-block selection still gets recorded cleanly in doc.pins!
      sel.removeAllRanges();
    }
  });

  function renderDrawer() {
    if (drawerEl) { drawerEl.remove(); drawerEl = null; }
    if (!drawerOpen) return;
    const { mk, state, markDirty, toast, downloadFile } = CW;
    const doc = CW.getActiveDoc();
    const pins = ensurePins(doc);

    const d = mk('aside', 'cw-pins-drawer');
    const head = mk('div', 'cw-pins-head');
    const hLeft = mk('div');
    hLeft.append(
      mk('strong', null, `📌 Callout Pins (${pins.length})`),
      mk('div', null, `Session: ${state.sessionId}`),
    );
    hLeft.lastChild.style.cssText = 'font-size:11px;color:var(--cw-muted);font-family:ui-monospace,Consolas,monospace';
    const closeB = mk('button', 'cw-rsub', '✕');
    closeB.type = 'button';
    closeB.onclick = () => openDrawer(false);
    head.append(hLeft, closeB);

    const body = mk('div', 'cw-pins-body');
    if (!pins.length) {
      const empty = mk('div', null, 'No highlights yet. Click 🖍 Highlight in the top bar to drag an area callout or highlight text — each highlight gets a tracked Pin ID (P1, P2, ...).');
      empty.style.cssText = 'font-size:12.5px;color:var(--cw-muted);padding:12px';
      body.append(empty);
    } else {
      pins.forEach((p, idx) => {
        const card = mk('div', 'cw-pin-card');
        const ch = mk('div', 'cw-pin-card-head');
        const idPill = mk('span', 'cw-pin-id', `📌 ${p.shortId}`);
        idPill.style.background = p.color;
        const fullTxt = mk('span', null, p.fullId);
        fullTxt.style.cssText = 'font:600 10.5px ui-monospace,Consolas,monospace;color:var(--cw-muted);overflow:hidden;text-overflow:ellipsis';
        const del = mk('button', 'cw-rsub', '🗑');
        del.type = 'button';
        del.title = 'Delete pin';
        del.onclick = () => {
          pins.splice(idx, 1);
          markDirty();
          updateBadge();
          renderLayer();
          renderDrawer();
          emitPin('delete', p, doc);
        };
        ch.append(idPill, fullTxt, del);
        card.append(ch);

        if (p.quote) card.append(mk('div', 'cw-pin-quote', `“${p.quote}”`));
        else if (p.rect) card.append(mk('div', 'cw-pin-quote', `Area (${p.rect.x}%, ${p.rect.y}%) · ${p.rect.w}% × ${p.rect.h}%`));

        const noteInp = mk('textarea', 'cw-pin-note');
        noteInp.rows = 2;
        noteInp.placeholder = 'Add callout note or comment...';
        noteInp.value = p.note || '';
        noteInp.oninput = () => {
          p.note = noteInp.value;
          markDirty();
          renderLayer();
          emitPin('update', p, doc);
        };
        card.append(noteInp);

        const acts = mk('div', 'cw-rrow');
        const jumpB = mk('button', 'cw-rsub', '🎯 Locate');
        jumpB.type = 'button';
        jumpB.onclick = () => { flashPin(p.shortId); emitPin('select', p, doc); };
        const copyB = mk('button', 'cw-rsub', '📋 Copy ID');
        copyB.type = 'button';
        copyB.onclick = () => navigator.clipboard && navigator.clipboard.writeText(p.fullId).then(() => toast('Copied ' + p.fullId));
        acts.append(jumpB, copyB);
        card.append(acts);
        body.append(card);
      });
    }

    const foot = mk('div', 'cw-pins-head');
    const expB = mk('button', 'cw-rsub', '⬇ Export Pins JSON');
    expB.type = 'button';
    expB.onclick = () => downloadFile((doc ? doc.title : 'doc') + '-pins.json', JSON.stringify({ sessionId: state.sessionId, docId: doc && doc.id, pins }, null, 2), 'application/json');
    const hlNow = mk('button', 'cw-rsub on', active ? '🖍 Highlighting ON' : '🖍 Start Highlight');
    hlNow.type = 'button';
    hlNow.onclick = () => { setActive(!active); renderDrawer(); };
    foot.append(expB, hlNow);

    d.append(head, body, foot);
    document.body.appendChild(d);
    drawerEl = d;
  }

  function setActive(on) {
    active = Boolean(on);
    updateBadge();
    renderBar();
    renderLayer();
  }

  function openDrawer(on) {
    drawerOpen = Boolean(on);
    renderDrawer();
  }

  function refresh() {
    updateBadge();
    renderBar();
    renderLayer();
    if (drawerOpen) renderDrawer();
  }

  window.CraftWorksHighlighter = { setActive, toggle: () => setActive(!active), openDrawer, toggleDrawer: () => openDrawer(!drawerOpen), refresh, addPin, flashPin };
})();

/* CraftWorks Module: PowerPoint (16:9 Slide Deck Studio + 5 Themes + Fullscreen F5 Present Mode) */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  const THEMES = {
    office: { name: 'Office Blue', bg: 'linear-gradient(135deg,#1e3a8a,#1d4ed8)', color: '#ffffff' },
    slate: { name: 'Midnight Slate', bg: 'linear-gradient(135deg,#0f172a,#1e293b)', color: '#f8fafc' },
    emerald: { name: 'Emerald Studio', bg: 'linear-gradient(135deg,#064e3b,#047857)', color: '#ecfdf5' },
    parchment: { name: 'Warm Cream', bg: 'linear-gradient(135deg,#fefce8,#f5f0dc)', color: '#1c1917' },
    minimal: { name: 'Minimal White', bg: '#ffffff', color: '#0f172a' },
  };

  function renderSlides(doc, host) {
    const { mk, markDirty, setStatus, toast, buildRibbon, downloadFile, state } = CW;
    if (!Array.isArray(doc.slides) || !doc.slides.length) {
      doc.slides = [{ title: 'New Slide', subtitle: 'Subtitle', body: '• Point 1\n• Point 2', notes: '' }];
    }
    doc.activeSlide = Math.max(0, Math.min(doc.slides.length - 1, doc.activeSlide || 0));

    const wrap = mk('div', 'cw-sl-wrap');
    const rail = mk('aside', 'cw-sl-rail');
    const main = mk('div', 'cw-sl-main');
    wrap.append(rail, main);
    host.append(wrap);

    let canvasEl = null;

    function draw() {
      const th = THEMES[doc.theme] || THEMES.office;
      const idx = Math.max(0, Math.min(doc.slides.length - 1, doc.activeSlide || 0));
      doc.activeSlide = idx;
      const cur = doc.slides[idx];

      // Left slide thumbnails
      rail.textContent = '';
      doc.slides.forEach((sl, i) => {
        const t = mk('div', 'cw-sl-thumb' + (i === idx ? ' active' : ''));
        t.style.background = th.bg;
        t.style.color = th.color;
        const num = mk('div', null, `${i + 1}. ${sl.title || 'Untitled'}`);
        num.style.fontWeight = '700';
        const sub = mk('div', null, sl.subtitle || '');
        sub.style.opacity = '0.8';
        t.append(num, sub);
        t.onclick = () => { doc.activeSlide = i; draw(); };
        rail.append(t);
      });

      // Main 16:9 canvas + speaker notes
      main.textContent = '';
      const canvas = mk('div', 'cw-slide-canvas');
      canvas.style.background = th.bg;
      canvas.style.color = th.color;
      canvas.style.transform = `scale(${(state.zoom || 100) / 100})`;
      canvasEl = canvas;

      const sTitle = mk('div', 'cw-slide-title', cur.title || '');
      sTitle.contentEditable = state.readonly ? 'false' : 'true';
      sTitle.oninput = () => { cur.title = sTitle.textContent; markDirty(); };

      const sSub = mk('div', 'cw-slide-sub', cur.subtitle || '');
      sSub.contentEditable = state.readonly ? 'false' : 'true';
      sSub.oninput = () => { cur.subtitle = sSub.textContent; markDirty(); };

      const sBody = mk('div', 'cw-slide-body', cur.body || '');
      sBody.contentEditable = state.readonly ? 'false' : 'true';
      sBody.oninput = () => { cur.body = sBody.innerText; markDirty(); };

      canvas.append(sTitle, sSub, sBody);

      const notes = mk('textarea', 'cw-sl-notes');
      notes.rows = 2;
      notes.placeholder = 'Speaker notes for this slide...';
      notes.value = cur.notes || '';
      notes.readOnly = Boolean(state.readonly);
      notes.oninput = () => { cur.notes = notes.value; markDirty(); };

      main.append(canvas, notes);
      // Compact floating slide stepper so users can stop on any exact slide inside a View-Mode / SynCraft card
      if (state.readonly && doc.slides.length > 1) {
        const nav = mk('div');
        nav.style.cssText = 'position:absolute;bottom:8px;left:50%;transform:translateX(-50%);display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:rgba(15,23,42,.78);color:#fff;font:700 11.5px inherit;z-index:20;backdrop-filter:blur(4px)';
        const pB = mk('button', 'cw-qbtn', '◀'); pB.style.color = '#fff'; pB.disabled = idx === 0;
        pB.onclick = () => { doc.activeSlide = idx - 1; draw(); CW.emitViewState && CW.emitViewState(); };
        const nB = mk('button', 'cw-qbtn', '▶'); nB.style.color = '#fff'; nB.disabled = idx >= doc.slides.length - 1;
        nB.onclick = () => { doc.activeSlide = idx + 1; draw(); CW.emitViewState && CW.emitViewState(); };
        nav.append(pB, mk('span', null, `Slide ${idx + 1} / ${doc.slides.length}`), nB);
        main.append(nav);
      }
      setStatus(`PowerPoint · Slide ${idx + 1} of ${doc.slides.length}`, th.name);
    }

    function startPresent() {
      const ov = document.getElementById('cwPresentOverlay');
      if (!ov) return;
      let pIdx = doc.activeSlide || 0;
      const th = THEMES[doc.theme] || THEMES.office;

      function drawPresent() {
        ov.textContent = '';
        const sl = doc.slides[pIdx];
        const stage = mk('div', 'cw-slide-canvas');
        stage.style.cssText = `width:min(1180px,96vw);background:${th.bg};color:${th.color};padding:56px 70px`;
        const h = mk('div', 'cw-slide-title', sl.title || ''); h.style.fontSize = '2.7rem';
        const s = mk('div', 'cw-slide-sub', sl.subtitle || ''); s.style.fontSize = '1.4rem';
        const b = mk('div', 'cw-slide-body', sl.body || ''); b.style.fontSize = '1.25rem';
        stage.append(h, s, b);

        const nav = mk('div');
        nav.style.cssText = 'display:flex;gap:10px;align-items:center;margin-top:16px;color:#fff';
        const bPrev = mk('button', 'cw-qbtn', '← Prev'); bPrev.onclick = () => { if (pIdx > 0) { pIdx--; drawPresent(); } };
        const bNext = mk('button', 'cw-qbtn', 'Next →'); bNext.onclick = () => { if (pIdx < doc.slides.length - 1) { pIdx++; drawPresent(); } };
        const bExit = mk('button', 'cw-qbtn', '✕ Exit (Esc)'); bExit.onclick = stopPresent;
        nav.append(bPrev, mk('span', null, `${pIdx + 1} / ${doc.slides.length}`), bNext, bExit);
        ov.append(stage, nav);
      }

      const onKey = (e) => {
        if (e.key === 'Escape') stopPresent();
        else if (e.key === 'ArrowRight' || e.key === ' ') { if (pIdx < doc.slides.length - 1) { pIdx++; drawPresent(); } }
        else if (e.key === 'ArrowLeft') { if (pIdx > 0) { pIdx--; drawPresent(); } }
      };
      function stopPresent() {
        document.removeEventListener('keydown', onKey);
        ov.style.display = 'none';
      }
      document.addEventListener('keydown', onKey);
      ov.style.display = 'flex';
      drawPresent();
    }

    function exportHtmlDeck() {
      const th = THEMES[doc.theme] || THEMES.office;
      const esc = (s) => String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(doc.title)}</title><style>body{margin:0;background:#111;font-family:"Segoe UI",sans-serif;padding:24px}.sl{max-width:960px;aspect-ratio:16/9;margin:0 auto 24px;border-radius:12px;padding:48px 60px;background:${th.bg};color:${th.color};display:flex;flex-direction:column;justify-content:center;gap:14px;page-break-after:always}h1{margin:0;font-size:2.3rem}h2{margin:0;opacity:.85;font-weight:500}pre{margin:0;font:1.1rem/1.6 inherit;white-space:pre-wrap}</style></head><body>${doc.slides.map((s) => `<section class="sl"><h1>${esc(s.title)}</h1><h2>${esc(s.subtitle)}</h2><pre>${esc(s.body)}</pre></section>`).join('')}</body></html>`;
      downloadFile((doc.title || 'presentation') + '.html', html, 'text/html');
    }

    const themeSel = mk('select', 'cw-rsel');
    Object.entries(THEMES).forEach(([k, v]) => {
      const o = mk('option', null, v.name); o.value = k; if (k === (doc.theme || 'office')) o.selected = true; themeSel.append(o);
    });
    themeSel.onchange = () => { doc.theme = themeSel.value; markDirty(); draw(); };

    buildRibbon([
      {
        label: 'Slides',
        items: [
          { big: true, icon: '➕', label: 'New Slide', onClick: () => {
            doc.slides.splice(doc.activeSlide + 1, 0, { title: 'New Slide', subtitle: 'Subtitle', body: '• Key point', notes: '' });
            doc.activeSlide += 1; markDirty(); draw();
          } },
          { stack: [
            { icon: '❐', label: 'Duplicate', onClick: () => { const c = Object.assign({}, doc.slides[doc.activeSlide]); doc.slides.splice(doc.activeSlide + 1, 0, c); doc.activeSlide += 1; markDirty(); draw(); } },
            { icon: '↑', label: 'Move Up', onClick: () => { const i = doc.activeSlide; if (i > 0) { const t = doc.slides[i - 1]; doc.slides[i - 1] = doc.slides[i]; doc.slides[i] = t; doc.activeSlide = i - 1; markDirty(); draw(); } } },
            { icon: '🗑', label: 'Delete Slide', onClick: () => { if (doc.slides.length <= 1) { toast('Deck needs at least 1 slide'); return; } doc.slides.splice(doc.activeSlide, 1); doc.activeSlide = Math.max(0, doc.activeSlide - 1); markDirty(); draw(); } },
          ] },
        ],
      },
      {
        label: 'Design',
        items: [{ stack: [{ el: mk('span', null, 'Theme:') }, { el: themeSel }] }],
      },
      {
        label: 'Slide Show',
        items: [
          { big: true, icon: '▶', label: 'Present', title: 'Fullscreen Slide Show (F5)', onClick: startPresent },
          { stack: [
            { icon: '🌐', label: 'Export HTML', onClick: exportHtmlDeck },
            { icon: '🖨', label: 'Print Handout', onClick: () => window.print() },
          ] },
        ],
      },
    ]);

    draw();
    return {
      onZoom(z) { if (canvasEl) canvasEl.style.transform = `scale(${z / 100})`; },
      present: startPresent,
    };
  }

  CW.registerModule('slides', renderSlides);
})();

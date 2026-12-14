/* CraftWorks Standalone Fullscreen Slide Presenter (js/craftworks-present.js)
   Zero CraftWorks-core dependency. Can be vendored standalone by SynCraft or any web app.
   API: window.CraftWorksPresent = { v: 1, open(slides, { start, onClose, theme }) } */
(function (root) {
  'use strict';

  const THEMES = {
    office: { name: 'Office Blue', bg: 'linear-gradient(135deg,#1e3a8a,#1d4ed8)', color: '#ffffff' },
    slate: { name: 'Midnight Slate', bg: 'linear-gradient(135deg,#0f172a,#1e293b)', color: '#f8fafc' },
    emerald: { name: 'Emerald Studio', bg: 'linear-gradient(135deg,#064e3b,#047857)', color: '#ecfdf5' },
    parchment: { name: 'Warm Cream', bg: 'linear-gradient(135deg,#fefce8,#f5f0dc)', color: '#1c1917' },
    minimal: { name: 'Minimal White', bg: '#ffffff', color: '#0f172a' },
  };

  function cleanSlideHtml(html) {
    if (root && root.CraftWorksImport && typeof root.CraftWorksImport.cleanHtml === 'function') {
      return root.CraftWorksImport.cleanHtml(html);
    }
    // Lightweight safe fallback if vendored without craftworks-import.js
    return String(html || '')
      .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|link|meta|base)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
      .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|link|meta|base)\b[^>]*\/?>/gi, '')
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s+(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*image\/svg\+xml):[^"']*\2/gi, '');
  }

  function open(slides, opts) {
    if (typeof document === 'undefined' || !Array.isArray(slides) || !slides.length) return null;
    const options = opts && typeof opts === 'object' ? opts : {};
    const th = (typeof options.theme === 'string' ? THEMES[options.theme] : options.theme) || THEMES.office;
    let pIdx = Math.max(0, Math.min(slides.length - 1, Number(options.start) || 0));

    let ov = document.getElementById('cwPresentOverlay');
    let createdOwn = false;
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'cwPresentOverlay';
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(9,13,22,.96);z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;font-family:"Segoe UI",system-ui,sans-serif';
      document.body.appendChild(ov);
      createdOwn = true;
    }

    function draw() {
      ov.textContent = '';
      const sl = slides[pIdx] || {};
      const stage = document.createElement('div');
      stage.className = 'cw-slide-canvas';
      stage.style.cssText = `width:min(1180px,96vw);aspect-ratio:16/9;border-radius:12px;box-shadow:0 24px 60px rgba(0,0,0,.5);display:flex;flex-direction:column;justify-content:center;gap:14px;overflow:auto;box-sizing:border-box;background:${th.bg};color:${th.color};padding:56px 70px`;

      if (sl.html) {
        const wrap = document.createElement('div');
        wrap.innerHTML = cleanSlideHtml(sl.html);
        stage.appendChild(wrap);
      } else {
        const h = document.createElement('div');
        h.className = 'cw-slide-title';
        h.style.cssText = 'font-size:2.7rem;font-weight:700;line-height:1.15';
        h.textContent = sl.title || '';

        const s = document.createElement('div');
        s.className = 'cw-slide-sub';
        s.style.cssText = 'font-size:1.4rem;opacity:.88;font-weight:500';
        s.textContent = sl.subtitle || '';

        const b = document.createElement('div');
        b.className = 'cw-slide-body';
        b.style.cssText = 'font-size:1.25rem;line-height:1.6;white-space:pre-wrap;margin-top:8px';
        b.textContent = sl.body || '';

        stage.append(h, s, b);
      }

      const nav = document.createElement('div');
      nav.style.cssText = 'display:flex;gap:10px;align-items:center;margin-top:16px;color:#fff';
      const mkBtn = (label, fn, disabled) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cw-qbtn';
        btn.textContent = label;
        btn.disabled = Boolean(disabled);
        btn.style.cssText = 'padding:6px 14px;border-radius:6px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.12);color:#fff;cursor:pointer;font:600 13px inherit';
        btn.onclick = fn;
        return btn;
      };
      const bPrev = mkBtn('← Prev', () => { if (pIdx > 0) { pIdx--; draw(); } }, pIdx === 0);
      const counter = document.createElement('span');
      counter.textContent = `${pIdx + 1} / ${slides.length}`;
      const bNext = mkBtn('Next →', () => { if (pIdx < slides.length - 1) { pIdx++; draw(); } }, pIdx >= slides.length - 1);
      const bExit = mkBtn('✕ Exit (Esc)', close, false);
      nav.append(bPrev, counter, bNext, bExit);
      ov.append(stage, nav);
    }

    function onKey(e) {
      if (e.key === 'Escape') { close(); }
      else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        if (pIdx < slides.length - 1) { pIdx++; draw(); }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        if (pIdx > 0) { pIdx--; draw(); }
      } else if (e.key === 'Home') {
        pIdx = 0; draw();
      } else if (e.key === 'End') {
        pIdx = slides.length - 1; draw();
      }
    }

    function close() {
      document.removeEventListener('keydown', onKey);
      ov.style.display = 'none';
      ov.textContent = '';
      if (createdOwn && ov.parentNode) ov.parentNode.removeChild(ov);
      if (typeof options.onClose === 'function') options.onClose(pIdx);
    }

    document.addEventListener('keydown', onKey);
    ov.style.display = 'flex';
    draw();
    return { close, goTo(i) { pIdx = Math.max(0, Math.min(slides.length - 1, Number(i) || 0)); draw(); } };
  }

  const api = { v: 1, open, THEMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CraftWorksPresent = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);

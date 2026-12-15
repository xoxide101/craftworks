/* CraftWorks Studio Data Layers & Inline Object Embedder (js/craftworks-studio-layers.js)
 * - Upgrades emoji tabs to crisp monochrome SVG icons (Craft Suite standard)
 * - Adds Document Data Layers Drawer (Pins, Embedded Inline Objects, Compact Ribbon, Page Guides)
 * - Adds Inline Object Embedder (embed PDF, Images, DOCX/RTF/XLSX/PPTX/EPUB/CBZ/MD/HTML directly
 *   as visual layered objects inside the active document) */
(function () {
  'use strict';

  const ICONS = {
    hub: '<svg class="cw-svg-ico" viewBox="0 0 16 16"><rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/></svg>',
    word: '<svg class="cw-svg-ico" viewBox="0 0 16 16"><path d="M3 2h7l3 3v9H3z"/><line x1="5" y1="7" x2="11" y2="7"/><line x1="5" y1="10" x2="11" y2="10"/><line x1="5" y1="13" x2="8.5" y2="13"/></svg>',
    sheet: '<svg class="cw-svg-ico" viewBox="0 0 16 16"><rect x="2" y="2.5" width="12" height="11" rx="1"/><line x1="2" y1="6.5" x2="14" y2="6.5"/><line x1="2" y1="10" x2="14" y2="10"/><line x1="6.5" y1="2.5" x2="6.5" y2="13.5"/></svg>',
    graph: '<svg class="cw-svg-ico" viewBox="0 0 16 16"><line x1="2.5" y1="13.5" x2="14" y2="13.5"/><rect x="4" y="8" width="2" height="5.5"/><rect x="7.5" y="5" width="2" height="8.5"/><rect x="11" y="3" width="2" height="10.5"/></svg>',
    notepad: '<svg class="cw-svg-ico" viewBox="0 0 16 16"><rect x="3" y="2" width="10" height="12" rx="1"/><line x1="5.5" y1="5.5" x2="10.5" y2="5.5"/><line x1="5.5" y1="8.5" x2="10.5" y2="8.5"/><line x1="5.5" y1="11.5" x2="8.5" y2="11.5"/></svg>',
    slides: '<svg class="cw-svg-ico" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="8.5" rx="1"/><line x1="8" y1="11.5" x2="8" y2="14"/><line x1="5" y1="14" x2="11" y2="14"/></svg>',
    image: '<svg class="cw-svg-ico" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="10" rx="1"/><circle cx="5.5" cy="6.2" r="1.2"/><path d="M2.5 11.5l3.2-3 2.5 2.2 2-2 3.3 2.8"/></svg>',
    viewer: '<svg class="cw-svg-ico" viewBox="0 0 16 16"><path d="M2.5 3.5c2 0 4 .5 5.5 1.8 1.5-1.3 3.5-1.8 5.5-1.8v9.5c-2 0-4 .5-5.5 1.8-1.5-1.3-3.5-1.8-5.5-1.8z"/></svg>',
  };

  const state = { pins: true, embeds: true, compact: false, guides: false };
  const embeddedList = [];

  function upgradeTabIcons() {
    document.querySelectorAll('#cwTabs .cw-tab[data-mod]').forEach((tab) => {
      const mod = tab.dataset.mod;
      if (!ICONS[mod] || tab.dataset.svgDone) return;
      tab.dataset.svgDone = '1';
      const label = (tab.textContent || '').replace(/^[^\wA-Za-z]+/, '').trim();
      tab.innerHTML = ICONS[mod] + label;
    });
  }

  function applyLayers() {
    document.body.classList.toggle('cw-hide-pins', !state.pins);
    document.body.classList.toggle('cw-hide-embeds', !state.embeds);
    document.body.classList.toggle('cw-compact-ribbon', !!state.compact);
    document.body.classList.toggle('cw-page-guides', !!state.guides);
  }

  function escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  async function embedFileInline(file) {
    if (!file) return;
    const host = document.querySelector('#cwWorkspace [contenteditable="true"], #cwWorkspace .cw-word-page, #cwWorkspace .cw-page, #cwWorkspace');
    if (!host) return;

    const card = document.createElement('div');
    card.className = 'cw-inline-obj';
    card.contentEditable = 'false';
    const id = 'emb-' + Date.now();
    card.dataset.embedId = id;

    const head = document.createElement('div');
    head.className = 'cw-inline-obj-head';
    head.innerHTML = `<span>Inline Object · ${escHtml(file.name)} (${Math.max(1, Math.round(file.size / 1024))} KB)</span>`;
    const rm = document.createElement('button');
    rm.type = 'button'; rm.textContent = 'Remove ✕';
    rm.style.cssText = 'border:1px solid rgba(255,255,255,0.4);background:rgba(255,255,255,0.14);color:#fff;border-radius:4px;padding:1px 6px;font-size:11px;cursor:pointer';
    rm.onclick = () => { card.remove(); };
    head.appendChild(rm);

    const body = document.createElement('div');
    body.className = 'cw-inline-obj-body';

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (/^(png|jpe?g|gif|webp|bmp|svg|ico)$/.test(ext)) {
      const url = URL.createObjectURL(file);
      const img = document.createElement('img'); img.src = url; img.alt = file.name;
      body.appendChild(img);
    } else if (ext === 'pdf') {
      const url = URL.createObjectURL(file);
      const ifr = document.createElement('iframe'); ifr.src = url; ifr.title = file.name;
      body.appendChild(ifr);
    } else if (window.CraftWorksImport && typeof window.CraftWorksImport.read === 'function') {
      try {
        const res = await window.CraftWorksImport.read(file);
        const text = res && (res.text || (Array.isArray(res.slides) ? res.slides.map((s, i) => `Slide ${i + 1}: ${s.title || ''}\n${s.body || ''}`).join('\n\n') : '') || (Array.isArray(res.rows) ? res.rows.map((r) => r.join(' | ')).join('\n') : ''));
        const pre = document.createElement('pre');
        pre.textContent = (text || '(Imported document ready)').slice(0, 6000);
        body.appendChild(pre);
      } catch (err) {
        const pre = document.createElement('pre');
        pre.textContent = 'Could not parse inline preview: ' + err.message;
        body.appendChild(pre);
      }
    } else {
      const pre = document.createElement('pre');
      pre.textContent = (await file.text()).slice(0, 6000);
      body.appendChild(pre);
    }

    card.append(head, body);
    host.appendChild(card);
    embeddedList.push({ id, name: file.name, ext });
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function triggerInlineEmbed() {
    let inp = document.getElementById('cw-inline-embed-input');
    if (!inp) {
      inp = document.createElement('input');
      inp.type = 'file'; inp.id = 'cw-inline-embed-input'; inp.style.display = 'none';
      inp.accept = '.pdf,.png,.jpg,.jpeg,.webp,.gif,.svg,.docx,.rtf,.odt,.xlsx,.ods,.csv,.pptx,.epub,.cbz,.eml,.vcf,.ics,.md,.txt,.html';
      inp.onchange = () => { if (inp.files && inp.files[0]) embedFileInline(inp.files[0]); inp.value = ''; };
      document.body.appendChild(inp);
    }
    inp.click();
  }

  function openPanel() {
    const old = document.getElementById('cw-dl-pop');
    if (old) { old.remove(); return; }

    const pop = document.createElement('div');
    pop.id = 'cw-dl-pop'; pop.className = 'cw-dl-pop';

    const hd = document.createElement('div'); hd.className = 'cw-dl-head';
    hd.innerHTML = '<strong>Document Data Layers &amp; Embeds</strong>';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'cw-dl-btn'; x.textContent = '✕';
    x.onclick = () => pop.remove();
    hd.appendChild(x);

    const mkToggle = (lbl, key) => {
      const row = document.createElement('div'); row.className = 'cw-dl-row';
      const l = document.createElement('label');
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!state[key];
      cb.onchange = () => { state[key] = cb.checked; applyLayers(); };
      l.append(cb, document.createTextNode(lbl));
      row.appendChild(l); return row;
    };

    const bEmbed = document.createElement('button');
    bEmbed.type = 'button'; bEmbed.className = 'cw-dl-btn pri'; bEmbed.style.justifyContent = 'center';
    bEmbed.textContent = '+ Embed Inline PDF / Image / Doc (73 Formats)';
    bEmbed.onclick = triggerInlineEmbed;

    const info = document.createElement('div');
    info.style.cssText = 'font-size:11px;opacity:0.75';
    const embCount = document.querySelectorAll('.cw-inline-obj').length;
    info.textContent = `${embCount} inline embedded object(s) in current workspace.`;

    pop.append(
      hd,
      mkToggle('Highlighter Pins & Callouts Layer', 'pins'),
      mkToggle('Embedded Inline Objects Layer', 'embeds'),
      mkToggle('Print Margin Page Guides', 'guides'),
      mkToggle('Compact Ribbon Density', 'compact'),
      bEmbed,
      info,
    );
    document.body.appendChild(pop);
  }

  function injectFab() {
    if (document.getElementById('cw-dl-fab')) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'cw-dl-fab'; btn.className = 'cw-dl-fab';
    btn.title = 'Document Data Layers & Inline Object Embedder';
    btn.innerHTML = '<svg viewBox="0 0 16 16"><polygon points="8,2 14,5.5 8,9 2,5.5"/><polyline points="2,8.5 8,12 14,8.5"/><polyline points="2,11.5 8,15 14,11.5"/></svg><span>Layers &amp; Embed</span>';
    btn.onclick = openPanel;
    document.body.appendChild(btn);
  }

  function init() {
    upgradeTabIcons();
    injectFab();
    applyLayers();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.CraftWorksDataLayers = { open: openPanel, embedFileInline, triggerInlineEmbed };
})();

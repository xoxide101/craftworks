/* CraftWorks Main App Controller — Works Task Hub, Tabs, File Menu, Zoom & Plugin postMessage Bridge */
(function () {
  'use strict';
  const CW = window.CraftWorks;
  const { state, mk, defaultDoc, TEMPLATES, loadAll, saveAll, markDirty, getActiveDoc, setStatus, toast, downloadFile, buildRibbon, THEME_KEY } = CW;

  let activeCtrl = null;
  const MOD_ICONS = { word: '📝', sheet: '📊', graph: '📈', notepad: '🗒️', slides: '📽️', image: '🖼️', viewer: '📚' };

  function renderHub(host) {
    buildRibbon([
      {
        label: 'Create New',
        items: [
          { big: true, icon: '📝', label: 'Word', onClick: () => createAndOpen('word') },
          { stack: [
            { icon: '📊', label: 'New Spreadsheet', onClick: () => createAndOpen('sheet') },
            { icon: '📈', label: 'New Graph', onClick: () => createAndOpen('graph') },
            { icon: '🗒️', label: 'New Notepad', onClick: () => createAndOpen('notepad') },
          ] },
        ],
      },
      {
        label: 'Present & Files',
        items: [
          { big: true, icon: '📽️', label: 'Slides', onClick: () => createAndOpen('slides') },
          { stack: [
            { icon: '📂', label: 'Open File...', onClick: () => document.getElementById('cwFileInput').click() },
            { icon: '🧩', label: 'Plugin Demo', onClick: () => window.open('plugin-demo.html', '_blank') },
          ] },
        ],
      },
    ]);

    const hub = mk('div', 'cw-hub');
    const hero = mk('div', 'cw-hub-hero');
    const hLeft = mk('div');
    hLeft.append(
      mk('h2', null, '💼 CraftWorks — What would you like to create?'),
      mk('p', null, 'True Microsoft Works & Classic Office suite — 100% offline, clean at any size, and embeddable as a document plugin in any Craft app.'),
    );
    const hRight = mk('button', 'cw-qbtn', '🧩 Test Plugin Embed');
    hRight.style.cssText = 'background:rgba(255,255,255,.18);padding:8px 13px;font-size:13px';
    hRight.onclick = () => window.open('plugin-demo.html', '_blank');
    hero.append(hLeft, hRight);
    hub.append(hero);

    // 5 Core Module Tiles
    const tiles = mk('div', 'cw-tiles');
    [
      ['word', '📝', 'Word Processor', 'Letters, reports, tables, printable pages & .doc/.html export'],
      ['sheet', '📊', 'Spreadsheet', 'Live formulas (=SUM, =AVG, =IF), currency formatting & CSV'],
      ['graph', '📈', 'Graphs Studio', 'Bar, Line, Area, Pie, Donut & Scatter charts (SVG / 600 DPI PNG)'],
      ['notepad', '🗒️', 'Notepad', 'Fast plain-text, code & Markdown editor with live split preview'],
      ['slides', '📽️', 'PowerPoint Slides', '16:9 slide decks, 5 themes, speaker notes & F5 Present Mode'],
      ['image', '🖼️', 'Image Viewer', 'View, rotate, flip, adjust & export PNG, JPG, WebP, GIF & SVG'],
      ['viewer', '📚', 'PDF & EPUB Viewer', 'Read PDFs and unpack/read EPUB books offline with chapters & themes'],
    ].forEach(([mod, ico, title, desc]) => {
      const t = mk('button', 'cw-tile');
      t.type = 'button';
      t.append(mk('span', 'tico', ico), mk('b', null, title), mk('small', null, desc));
      t.onclick = () => openOrCreate(mod);
      tiles.append(t);
    });
    hub.append(tiles);

    // Templates
    const tSec = mk('div', 'cw-hub-sec');
    tSec.append(mk('h3', null, 'Quick-Start Templates'));
    const tGrid = mk('div', 'cw-tpl-grid');
    TEMPLATES.forEach((tpl) => {
      const b = mk('button', 'cw-tpl');
      b.type = 'button';
      const ico = mk('span', null, tpl.icon); ico.style.fontSize = '22px';
      const txt = mk('div');
      txt.append(mk('b', null, tpl.name), mk('small', null, tpl.desc));
      b.append(ico, txt);
      b.onclick = () => {
        const d = tpl.make();
        state.docs.push(d);
        state.activeDocId = d.id;
        saveAll(true);
        openModule(d.mod);
      };
      tGrid.append(b);
    });
    tSec.append(tGrid);
    hub.append(tSec);

    // Recent / Open Documents
    const rSec = mk('div', 'cw-hub-sec');
    rSec.append(mk('h3', null, `Open & Saved Documents (${state.docs.length})`));
    const rGrid = mk('div', 'cw-tpl-grid');
    state.docs.forEach((d) => {
      const b = mk('button', 'cw-tpl');
      b.type = 'button';
      const ico = mk('span', null, MOD_ICONS[d.mod] || '📄'); ico.style.fontSize = '20px';
      const txt = mk('div');
      txt.append(mk('b', null, d.title), mk('small', null, `${d.mod.toUpperCase()} · ${new Date(d.updatedAt || Date.now()).toLocaleDateString()}`));
      b.append(ico, txt);
      b.onclick = () => { state.activeDocId = d.id; openModule(d.mod); };
      rGrid.append(b);
    });
    rSec.append(rGrid);
    hub.append(rSec);

    host.append(hub);
    setStatus('CraftWorks Hub · 7 Modules Ready', `${state.docs.length} saved local doc(s)`);
  }

  function createAndOpen(mod, title) {
    const d = defaultDoc(mod, title);
    state.docs.push(d);
    state.activeDocId = d.id;
    saveAll(true);
    openModule(mod);
  }

  function openOrCreate(mod) {
    const existing = state.docs.find((d) => d.mod === mod);
    if (existing) {
      state.activeDocId = existing.id;
      openModule(mod);
    } else {
      createAndOpen(mod);
    }
  }

  function renderDocTabs() {
    const bar = document.getElementById('cwDocTabs');
    if (!bar) return;
    bar.textContent = '';
    if (state.embed) { bar.style.display = 'none'; return; }
    bar.style.display = 'flex';
    state.docs.forEach((d) => {
      const tab = mk('div', 'cw-dtab' + (d.id === state.activeDocId && state.activeMod !== 'hub' ? ' active' : ''));
      const lbl = mk('span', null, `${MOD_ICONS[d.mod] || '📄'} ${d.title}`);
      lbl.onclick = () => { state.activeDocId = d.id; openModule(d.mod); };
      tab.append(lbl);
      if (state.docs.length > 1) {
        const x = mk('button', 'x', '✕');
        x.type = 'button';
        x.onclick = (e) => {
          e.stopPropagation();
          const idx = state.docs.findIndex((item) => item.id === d.id);
          if (idx >= 0) state.docs.splice(idx, 1);
          if (state.activeDocId === d.id) state.activeDocId = state.docs[0] ? state.docs[0].id : null;
          saveAll(true);
          openModule(state.docs[0] ? state.docs[0].mod : 'hub');
        };
        tab.append(x);
      }
      bar.append(tab);
    });
    const add = mk('button', 'cw-dtab-add', '+ New');
    add.type = 'button';
    add.onclick = () => openModule('hub');
    bar.append(add);
  }

  function openModule(mod) {
    state.activeMod = mod;
    const appEl = document.getElementById('cw-app');
    if (appEl) appEl.dataset.mod = mod;
    document.querySelectorAll('.cw-tab[data-mod]').forEach((b) => b.classList.toggle('active', b.dataset.mod === mod));
    const host = document.getElementById('cwWorkspace');
    host.textContent = '';
    activeCtrl = null;

    if (mod === 'hub') {
      document.getElementById('cwDocName').value = 'CraftWorks Hub';
      renderHub(host);
      renderDocTabs();
      return;
    }

    let doc = getActiveDoc();
    if (!doc || doc.mod !== mod) {
      const match = state.docs.find((d) => d.mod === mod);
      if (match) {
        doc = match;
        state.activeDocId = doc.id;
      } else {
        doc = defaultDoc(mod);
        state.docs.push(doc);
        state.activeDocId = doc.id;
      }
    }
    document.getElementById('cwDocName').value = doc.title || 'Untitled';
    const cvBtn = document.getElementById('cwCodeViewBtn');
    if (cvBtn) {
      cvBtn.textContent = state.codeView ? '</> Code' : '📄 Page';
      cvBtn.classList.toggle('on', Boolean(state.codeView));
    }
    if (state.codeView) {
      renderCodeView(doc, host);
    } else {
      const modFn = state.modules[mod];
      if (modFn) {
        try { activeCtrl = modFn(doc, host) || null; }
        catch (err) { toast('Module error: ' + err.message); console.error(err); }
      }
      if (doc && doc.textOnly) {
        const notice = mk('div', 'cw-textonly-notice', 'Only the text came out of this file. The original file is kept.');
        notice.style.cssText = 'position:sticky;top:0;z-index:15;padding:6px 14px;background:#fef3c7;color:#92400e;border-bottom:1px solid #f59e0b;font:600 12px/1.4 inherit;text-align:center';
        host.prepend(notice);
      }
    }
    renderDocTabs();
    fitProportional();
    if (doc && typeof doc.scrollY === 'number' && doc.scrollY > 0) {
      const scroller = host.querySelector('.cw-word-wrap, .cw-grid-scroll, .cw-sl-main') || host;
      setTimeout(() => { scroller.scrollTop = doc.scrollY; }, 30);
    }
    if (window.CraftWorksHighlighter) window.CraftWorksHighlighter.refresh();
  }

  function emitViewState() {
    if (!state.embed) return;
    const ws = document.getElementById('cwWorkspace');
    const scroller = ws && (ws.querySelector('.cw-word-wrap, .cw-grid-scroll, .cw-sl-main') || ws);
    const doc = getActiveDoc();
    CW.postToParent({
      type: 'cw:viewState',
      docId: doc ? doc.id : null,
      mod: state.activeMod,
      scale: state.scaleOverride || state.zoom,
      scrollY: scroller ? Math.round(scroller.scrollTop) : 0,
      scrollX: scroller ? Math.round(scroller.scrollLeft) : 0,
      activeSlide: doc && typeof doc.activeSlide === 'number' ? doc.activeSlide : 0,
    });
  }

  function renderCodeView(doc, host) {
    const raw = doc.rawSource != null ? String(doc.rawSource)
      : doc.html != null ? String(doc.html)
      : doc.text != null ? String(doc.text)
      : doc.csv != null ? String(doc.csv)
      : JSON.stringify(doc, null, 2);
    const wrap = mk('div', 'cw-np-wrap');
    const gutter = mk('div', 'cw-np-gutter');
    const ed = mk('textarea', 'cw-np-ed');
    ed.readOnly = true;
    ed.value = raw;
    const lines = raw.split('\n');
    gutter.textContent = lines.map((_, i) => i + 1).join('\n');
    ed.addEventListener('scroll', () => { gutter.scrollTop = ed.scrollTop; });
    wrap.append(gutter, ed);
    host.append(wrap);
    buildRibbon([
      {
        label: 'Preserved Source',
        items: [
          { big: true, icon: '📄', label: 'Page View', onClick: () => { state.codeView = false; openModule(state.activeMod); } },
          { stack: [
            { icon: '📋', label: 'Copy Raw Code', onClick: () => navigator.clipboard && navigator.clipboard.writeText(raw).then(() => toast('Copied raw source')) },
            { icon: '⬇', label: 'Download Raw', onClick: () => downloadFile(doc.origName || ((doc.title || 'source') + '.' + (doc.origExt || 'txt')), raw, 'text/plain') },
          ] },
        ],
      },
    ]);
    setStatus(`Code View (${(doc.origExt || doc.mod).toUpperCase()}) · ${lines.length} lines · ${raw.length.toLocaleString()} bytes`, 'Preserved Original Source');
  }

  /* Proportional auto-fit engine for SynCraft cards and narrow embedded panes */
  function fitProportional() {
    const w = window.innerWidth || 1000;
    const h = window.innerHeight || 700;
    const isCard = Boolean(state.card || (state.embed && (w < 580 || h < 420)));
    const isMicro = Boolean(state.embed && (w < 300 || h < 220));
    document.body.classList.toggle('cw-card', isCard);
    document.body.classList.toggle('cw-micro', isMicro);

    const ws = document.getElementById('cwWorkspace');
    if (!ws) return;
    const availW = Math.max(120, (ws.clientWidth || w) - 16);
    const availH = Math.max(80, (ws.clientHeight || h) - 16);
    const fixedScale = typeof state.scaleOverride === 'number' && state.scaleOverride > 0 ? state.scaleOverride / 100 : null;

    // 1. Word paper (816px logical width -> explicit chosen scale OR proportional card fit)
    const paper = ws.querySelector('.cw-paper');
    if (paper) {
      const scale = fixedScale != null ? fixedScale : (isCard ? Math.min(1, availW / 816) : (state.zoom || 100) / 100);
      paper.style.transform = `scale(${scale.toFixed(4)})`;
      paper.style.marginBottom = scale < 1 ? `-${Math.round(paper.offsetHeight * (1 - scale))}px` : '0px';
    }

    // 2. PowerPoint 16:9 slide (880x495 logical -> explicit scale OR proportional fit)
    const slide = ws.querySelector('.cw-slide-canvas');
    if (slide) {
      const scale = fixedScale != null ? fixedScale : (isCard ? Math.min(1, availW / 880, availH / 495) : (state.zoom || 100) / 100);
      slide.style.transform = `scale(${scale.toFixed(4)})`;
    }

    // 3. Graphs SVG card (responsive viewBox scales cleanly at 100% in card mode)
    const grCard = ws.querySelector('.cw-gr-card');
    if (grCard) {
      grCard.style.transform = fixedScale != null ? `scale(${fixedScale.toFixed(4)})` : (isCard ? 'none' : `scale(${(state.zoom || 100) / 100})`);
    }

    // 4. Viewer (hide outline sidebar automatically when narrow or in card view)
    const viewerGrid = state.activeMod === 'viewer' ? ws.firstElementChild : null;
    if (viewerGrid && viewerGrid.style) {
      const narrow = isCard || w < 540;
      viewerGrid.style.gridTemplateColumns = narrow ? '1fr' : '240px 1fr';
      if (viewerGrid.firstElementChild) viewerGrid.firstElementChild.style.display = narrow ? 'none' : 'flex';
    }
  }

  function applyViewEditState() {
    document.body.classList.toggle('cw-view', Boolean(state.readonly));
    document.body.classList.toggle('cw-single', Boolean(state.single));
    const cvBtn = document.getElementById('cwCodeViewBtn');
  if (cvBtn) {
    cvBtn.onclick = () => {
      state.codeView = !state.codeView;
      openModule(state.activeMod);
    };
  }
  const veBtn = document.getElementById('cwViewEditBtn');
    if (veBtn) {
      veBtn.textContent = state.readonly ? '👁 View Mode' : '✎ Edit Mode';
      veBtn.title = state.locked ? 'Locked in View Only mode by host app' : 'Click to toggle View Mode / Edit Mode';
      veBtn.style.display = state.locked ? 'none' : 'inline-flex';
    }
  }

  function openFileMenu() {
    const ov = document.getElementById('cwFileOverlay');
    ov.textContent = '';
    const menu = mk('div', 'cw-file-menu');
    menu.append(mk('h2', null, '💼 File'));
    const add = (ico, lbl, fn) => {
      const b = mk('button', 'cw-fitem', `${ico} ${lbl}`);
      b.type = 'button';
      b.onclick = () => { ov.style.display = 'none'; fn(); };
      menu.append(b);
    };
    add('🏠', 'Works Task Launcher (Home)', () => openModule('hub'));
    add('📝', 'New Word Document', () => createAndOpen('word'));
    add('📊', 'New Spreadsheet', () => createAndOpen('sheet'));
    add('📈', 'New Graph', () => createAndOpen('graph'));
    add('🗒️', 'New Notepad File', () => createAndOpen('notepad'));
    add('📽️', 'New PowerPoint Deck', () => createAndOpen('slides'));
    add('🖼️', 'Open Image Viewer', () => openOrCreate('image'));
    add('📚', 'Open PDF / EPUB / Comic (.cbz) Viewer', () => openOrCreate('viewer'));
    menu.append(mk('div', 'cw-fsep'));
    add('📂', 'Open File (.docx, .xlsx, .pptx, .rtf, .pdf, .epub, .cbz, .eml, .vcf, .ics, .html, .md, image)...', () => document.getElementById('cwFileInput').click());
    add('💾', 'Save Locally (Ctrl+S)', () => saveAll(false));
    add('⬇', 'Download CraftWorks File (.cw.json)', () => {
      const d = getActiveDoc();
      if (d) downloadFile((d.title || 'document') + '.cw.json', JSON.stringify(d, null, 2), 'application/json');
    });
    add('🖨', 'Print / Save as PDF', () => window.print());
    menu.append(mk('div', 'cw-fsep'));
    add('✕', 'Close Menu', () => {});
    ov.append(menu);
    ov.onclick = (e) => { if (e.target === ov) ov.style.display = 'none'; };
    ov.style.display = 'flex';
  }

  async function handleFileImport(file) {
    if (!file) return;
    const name = file.name || 'Imported';
    const low = name.toLowerCase();
    if (low.endsWith('.pdf') || low.endsWith('.epub') || low.endsWith('.cbz') || file.type === 'application/pdf') {
      const d = defaultDoc('viewer', name);
      state.docs.push(d);
      state.activeDocId = d.id;
      openModule('viewer');
      if (activeCtrl && activeCtrl.loadFile) activeCtrl.loadFile(file);
      return;
    }
    if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|bmp|ico)$/i.test(low)) {
      const d = defaultDoc('image', name);
      state.docs.push(d);
      state.activeDocId = d.id;
      openModule('image');
      if (activeCtrl && activeCtrl.loadFile) activeCtrl.loadFile(file);
      return;
    }
    if (window.CraftWorksImport && !low.endsWith('.json')) {
      const res = await window.CraftWorksImport.read(file);
      if (res) {
        const mod = res.kind === 'doc' ? 'word' : res.kind === 'text' ? 'notepad' : res.kind;
        const baseName = name.replace(/\.[^.]+$/, '');
        const doc = Object.assign(defaultDoc(mod, baseName), {
          html: res.html || undefined,
          text: res.text || undefined,
          cells: res.cells || undefined,
          slides: res.slides || undefined,
          rawSource: res.rawSource,
          origExt: res.origExt,
          origName: name,
          textOnly: Boolean(res.textOnly),
          warnings: res.warnings || [],
        });
        state.docs.push(doc);
        state.activeDocId = doc.id;
        state.codeView = false;
        saveAll(true);
        openModule(doc.mod);
        if (doc.textOnly) {
          toast('Only the text came out of this file. The original file is kept.');
        } else if (doc.warnings && doc.warnings.length) {
          toast('Notice: ' + doc.warnings[0]);
        } else {
          toast(`Opened "${name}" (${(doc.origExt || '').toUpperCase()})`);
        }
        return;
      }
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const name = file.name || 'Imported';
      const low = name.toLowerCase();
      let doc = null;
      if (low.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          if (parsed && parsed.mod && state.modules[parsed.mod]) {
            doc = Object.assign(parsed, { id: CW.uid(), updatedAt: Date.now() });
          }
        } catch {}
      }
      if (!doc && low.endsWith('.csv')) {
        doc = defaultDoc('sheet', name.replace(/\.csv$/i, ''));
        doc.cells = {}; doc.styles = {};
        const lines = text.split(/\r?\n/);
        lines.forEach((ln, r) => {
          ln.split(',').forEach((val, c) => {
            if (val.trim() !== '') {
              const col = String.fromCharCode(65 + (c % 26));
              doc.cells[col + (r + 1)] = val.replace(/^"|"$/g, '').trim();
            }
          });
        });
      } else if (!doc && (low.endsWith('.html') || low.endsWith('.htm'))) {
        doc = defaultDoc('word', name.replace(/\.html?$/i, ''));
        const m = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(text);
        doc.html = m ? m[1] : text;
      } else if (!doc) {
        doc = defaultDoc('notepad', name);
        doc.text = text;
      }
      state.docs.push(doc);
      state.activeDocId = doc.id;
      saveAll(true);
      openModule(doc.mod);
      toast(`Opened "${name}"`);
    };
    reader.readAsText(file);
  }

  // Wire global UI events
  loadAll();
  CW.openModule = openModule;

  if (state.embed) {
    document.body.classList.add('cw-embed');
    document.getElementById('cwEmbedBadge').style.display = 'inline-block';
    document.getElementById('cwPluginSaveBtn').style.display = state.readonly ? 'none' : 'inline-flex';
    document.getElementById('cwBackCraft').style.display = 'none';
  }
  applyViewEditState();

  const cvBtn = document.getElementById('cwCodeViewBtn');
  if (cvBtn) {
    cvBtn.onclick = () => {
      state.codeView = !state.codeView;
      openModule(state.activeMod);
    };
  }
  const veBtn = document.getElementById('cwViewEditBtn');
  if (veBtn) {
    veBtn.onclick = () => {
      if (state.locked) return;
      state.readonly = !state.readonly;
      applyViewEditState();
      openModule(state.activeMod);
      toast(state.readonly ? 'Switched to View Mode' : 'Switched to Edit Mode');
    };
  }
  const hlBtn = document.getElementById('cwHighlightBtn');
  if (hlBtn) hlBtn.onclick = () => window.CraftWorksHighlighter && window.CraftWorksHighlighter.toggle();
  const pinsBtn = document.getElementById('cwPinsBtn');
  if (pinsBtn) pinsBtn.onclick = () => window.CraftWorksHighlighter && window.CraftWorksHighlighter.toggleDrawer();

  document.getElementById('cwHomeBtn').onclick = () => openModule('hub');
  document.getElementById('cwFileTab').onclick = openFileMenu;
  document.getElementById('cwTabs').addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('.cw-tab[data-mod]') : null;
    if (b && b.dataset.mod) openModule(b.dataset.mod);
  });
  document.getElementById('qatSave').onclick = () => saveAll(false);
  document.getElementById('qatUndo').onclick = () => activeCtrl && activeCtrl.undo && activeCtrl.undo();
  document.getElementById('qatRedo').onclick = () => activeCtrl && activeCtrl.redo && activeCtrl.redo();
  document.getElementById('qatPrint').onclick = () => window.print();
  document.getElementById('cwThemeBtn').onclick = () => {
    const dark = document.documentElement.classList.toggle('dark');
    if (!state.embed) { try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch {} }
  };
  document.getElementById('cwPluginSaveBtn').onclick = () => {
    saveAll(true);
    CW.postToParent({ type: 'cw:done', doc: getActiveDoc() });
  };
  document.getElementById('cwDocName').oninput = (e) => {
    const d = getActiveDoc();
    if (d && state.activeMod !== 'hub') { d.title = e.target.value; markDirty(); renderDocTabs(); }
  };
  document.getElementById('cwFileInput').onchange = (e) => {
    if (e.target.files && e.target.files[0]) handleFileImport(e.target.files[0]);
    e.target.value = '';
  };

  // Zoom controls
  const zRange = document.getElementById('cwZoomRange');
  const zVal = document.getElementById('cwZoomVal');
  const applyZoom = (val) => {
    state.zoom = Math.max(50, Math.min(200, Number(val) || 100));
    zRange.value = String(state.zoom);
    zVal.textContent = state.zoom + '%';
    if (activeCtrl && activeCtrl.onZoom) activeCtrl.onZoom(state.zoom);
  };
  zRange.oninput = () => applyZoom(zRange.value);
  document.getElementById('cwZoomOut').onclick = () => applyZoom(state.zoom - 10);
  document.getElementById('cwZoomIn').onclick = () => applyZoom(state.zoom + 10);

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveAll(false); }
    else if (e.key === 'F5' && state.activeMod === 'slides' && activeCtrl && activeCtrl.present) { e.preventDefault(); activeCtrl.present(); }
  });

  // Plugin postMessage listener (STRICT same-origin parent check — rejects any third-party framer)
  window.addEventListener('message', (e) => {
    if (!CW.isTrustedParent(e)) return;
    const msg = e.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'cw:load') {
      const mod = msg.mode || (msg.doc && msg.doc.mod) || 'word';
      if (msg.viewMode === 'view' || msg.viewMode === 'edit') {
        state.readonly = msg.viewMode === 'view';
        applyViewEditState();
      }
      if (typeof msg.single === 'boolean') {
        state.single = msg.single;
        applyViewEditState();
      }
      if (msg.sessionId) state.sessionId = String(msg.sessionId);
      if (msg.scale != null) state.scaleOverride = msg.scale === 'auto' ? 'auto' : Number(msg.scale);
      const base = defaultDoc(mod, msg.title || (msg.doc && msg.doc.title));
      const merged = Object.assign(base, msg.doc || {}, { mod, id: (msg.doc && msg.doc.id) || base.id });
      if (merged.html) merged.html = CW.sanitizeHtml(merged.html);
      if (typeof msg.slide === 'number') merged.activeSlide = msg.slide;
      if (typeof msg.scrollY === 'number') merged.scrollY = msg.scrollY;
      const idx = state.docs.findIndex((d) => d.id === merged.id);
      if (idx >= 0) state.docs[idx] = merged;
      else state.docs.unshift(merged);
      state.activeDocId = merged.id;
      openModule(mod);
    } else if (msg.type === 'cw:setViewState') {
      if (msg.scale != null) { state.scaleOverride = msg.scale === 'auto' ? 'auto' : Number(msg.scale); fitProportional(); }
      const doc = getActiveDoc();
      if (doc && typeof msg.slide === 'number') { doc.activeSlide = msg.slide; openModule(state.activeMod); }
      if (typeof msg.scrollY === 'number') {
        const ws = document.getElementById('cwWorkspace');
        const sc = ws && (ws.querySelector('.cw-word-wrap, .cw-grid-scroll, .cw-sl-main') || ws);
        if (sc) sc.scrollTop = msg.scrollY;
      }
    } else if (msg.type === 'cw:setViewMode') {
      state.readonly = msg.viewMode === 'view';
      applyViewEditState();
      openModule(state.activeMod);
    } else if (msg.type === 'cw:get') {
      CW.postToParent({ type: 'cw:save', doc: getActiveDoc() });
    } else if (msg.type === 'cw:setMode' && msg.mode) {
      openModule(msg.mode);
    }
  });

  CW.emitViewState = emitViewState;
  window.addEventListener('resize', fitProportional);
  let scrollEmitTimer = null;
  document.getElementById('cwWorkspace').addEventListener('scroll', () => {
    if (scrollEmitTimer) clearTimeout(scrollEmitTimer);
    scrollEmitTimer = setTimeout(emitViewState, 220);
  }, true);
  if (typeof ResizeObserver !== 'undefined') {
    const wsEl = document.getElementById('cwWorkspace');
    if (wsEl) new ResizeObserver(fitProportional).observe(wsEl);
  }
  if (state.initSlide != null) {
    const d = getActiveDoc();
    if (d) d.activeSlide = state.initSlide;
  }
  if (state.initScrollY != null) {
    const d = getActiveDoc();
    if (d) d.scrollY = state.initScrollY;
  }
  openModule(state.activeMod);
  if (state.embed) {
    CW.postToParent({ type: 'cw:ready' });
  }
})();

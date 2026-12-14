/* CraftWorks Core — Multi-Document Store, File I/O, Templates, Ribbon Builder & Plugin Bridge */
(function () {
  'use strict';

  const STORE_KEY = 'craftworks-docs-v1';
  const THEME_KEY = 'craftworks-theme-v1';
  const params = new URLSearchParams(location.search);

  const mk = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = String(text);
    return e;
  };

  function uid() {
    return 'cw-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }

  function defaultDoc(mod, title) {
    const id = uid();
    if (mod === 'word') {
      return {
        id, mod: 'word', title: title || 'Untitled Document', updatedAt: Date.now(),
        html: '<h1>Untitled Document</h1><p>Start typing here — use the Office ribbon above for headings, fonts, alignment, lists, tables, and printing.</p>',
      };
    }
    if (mod === 'sheet') {
      return {
        id, mod: 'sheet', title: title || 'Budget Sheet', updatedAt: Date.now(),
        rows: 30, cols: 12,
        cells: {
          A1: 'Item', B1: 'Category', C1: 'Qty', D1: 'Unit Price', E1: 'Total',
          A2: 'Groceries', B2: 'Home', C2: '4', D2: '125', E2: '=C2*D2',
          A3: 'Utilities', B3: 'Home', C3: '1', D3: '185', E3: '=C3*D3',
          A4: 'Internet', B4: 'Home', C4: '1', D4: '65', E4: '=C4*D4',
          A5: 'Supplies', B5: 'Office', C5: '3', D5: '28', E5: '=C5*D5',
          A7: 'Grand Total', E7: '=SUM(E2:E5)',
          A8: 'Average', E8: '=AVG(E2:E5)',
        },
        styles: {
          A1: { b: 1, bg: '#dbeafe' }, B1: { b: 1, bg: '#dbeafe' }, C1: { b: 1, bg: '#dbeafe' },
          D1: { b: 1, bg: '#dbeafe' }, E1: { b: 1, bg: '#dbeafe' },
          A7: { b: 1 }, E7: { b: 1, fmt: 'currency' }, E8: { fmt: 'currency' },
          D2: { fmt: 'currency' }, D3: { fmt: 'currency' }, D4: { fmt: 'currency' }, D5: { fmt: 'currency' },
          E2: { fmt: 'currency' }, E3: { fmt: 'currency' }, E4: { fmt: 'currency' }, E5: { fmt: 'currency' },
        },
      };
    }
    if (mod === 'graph') {
      return {
        id, mod: 'graph', title: title || '3D Multi-Series Chart', updatedAt: Date.now(),
        chartType: 'bar3d',
        chartTitle: 'Quarterly Performance (3D Multi-Series)',
        xLabel: 'Quarter',
        yLabel: 'Value',
        palette: 'vivid',
        colorMode: 'series',
        depthScale: 100,
        showLegend: true,
        showValues: true,
        csv: 'Quarter,North,South,East\nQ1,22,16,34\nQ2,31,24,42\nQ3,27,36,38\nQ4,45,32,52',
      };
    }
    if (mod === 'notepad') {
      return {
        id, mod: 'notepad', title: title || 'Quick Notes.md', updatedAt: Date.now(),
        wrap: true, preview: false,
        text: '# Quick Notes\n\n- Plain text, Markdown, or JSON editor\n- Toggle **Preview** in the ribbon to see rendered Markdown\n- Works cleanly inside any Craft Suite app as a plugin\n',
      };
    }
    if (mod === 'slides') {
      return {
        id, mod: 'slides', title: title || 'New Presentation', updatedAt: Date.now(),
        theme: 'office', activeSlide: 0,
        slides: [
          { title: 'Welcome to CraftWorks', subtitle: 'Local-First Office Suite & Embeddable Document Plugin', body: '• Word Processor, Spreadsheet, Graphs, Notepad & Slides\n• 100% offline — zero cloud lock-in\n• Press F5 or click Present to view fullscreen', notes: 'Opening slide.' },
          { title: 'Key Highlights', subtitle: 'True Classic Works / Office Feel', body: '• Compact 1+3 Ribbon stays clean at every window size\n• Live Spreadsheet formulas (=SUM, =AVG, =IF) → SVG Graphs\n• Embeds directly into SynCraft, FoodCraft, MoneyCraft & more', notes: 'Walk through the 5 modules.' },
        ],
      };
    }
    if (mod === 'image') {
      return { id, mod: 'image', title: title || 'Image Viewer', updatedAt: Date.now(), src: '', rot: 0, flipH: false, flipV: false, bright: 100, contrast: 100, filter: 'none', checker: true };
    }
    if (mod === 'viewer') {
      return { id, mod: 'viewer', title: title || 'PDF & EPUB Viewer', updatedAt: Date.now(), kind: '', url: '', readerTheme: 'paper', fontSize: 16 };
    }
    return defaultDoc('word', title);
  }

  const TEMPLATES = [
    {
      name: 'Business Invoice', mod: 'word', icon: '🧾', desc: 'Clean printable invoice layout',
      make: () => Object.assign(defaultDoc('word', 'Invoice #1001'), {
        html: '<h1>INVOICE #1001</h1><p><strong>From:</strong> Your Business Name &nbsp;|&nbsp; <strong>Date:</strong> ' + new Date().toLocaleDateString() + '</p><p><strong>Bill To:</strong> Client Name</p><table><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr><tr><td>Consulting / Craft Services</td><td>4</td><td>$75.00</td><td>$300.00</td></tr><tr><td>Materials &amp; Setup</td><td>1</td><td>$50.00</td><td>$50.00</td></tr><tr><td colspan="3"><strong>Total Due</strong></td><td><strong>$350.00</strong></td></tr></table><p>Thank you for your business!</p>',
      }),
    },
    {
      name: 'Meeting Minutes', mod: 'word', icon: '📋', desc: 'Agenda, attendees & action items',
      make: () => Object.assign(defaultDoc('word', 'Meeting Notes'), {
        html: '<h1>Meeting Notes</h1><p><strong>Date:</strong> ' + new Date().toLocaleDateString() + ' &nbsp;|&nbsp; <strong>Attendees:</strong> Team</p><h2>Agenda</h2><ul><li>Project status review</li><li>Key decisions</li></ul><h2>Action Items</h2><ul><li>[ ] Follow up on open tasks</li></ul>',
      }),
    },
    {
      name: 'Monthly Budget Calc', mod: 'sheet', icon: '💰', desc: 'Formulas pre-wired with SUM & AVG',
      make: () => defaultDoc('sheet', 'Monthly Budget'),
    },
    {
      name: 'Quarterly Sales Graph', mod: 'graph', icon: '📊', desc: 'Instant SVG bar/line/pie chart',
      make: () => Object.assign(defaultDoc('graph', 'Quarterly Sales'), {
        chartType: 'line', chartTitle: 'Quarterly Revenue', xLabel: 'Quarter', yLabel: 'USD ($)',
        csv: 'Quarter,Revenue\nQ1,12400\nQ2,15800\nQ3,19200\nQ4,24600',
      }),
    },
    {
      name: 'Project README / Spec', mod: 'notepad', icon: '📝', desc: 'Markdown spec with live preview',
      make: () => Object.assign(defaultDoc('notepad', 'Project Spec.md'), {
        preview: true,
        text: '# Project Specification\n\n## Goals\n1. Fast, 100% offline\n2. Clean UI at every screen size\n\n## Tasks\n- [x] Core architecture\n- [ ] Live verification\n',
      }),
    },
    {
      name: 'Project Pitch Deck', mod: 'slides', icon: '📽️', desc: '3-slide executive presentation',
      make: () => Object.assign(defaultDoc('slides', 'Project Pitch'), {
        theme: 'slate',
        slides: [
          { title: 'Project Pitch', subtitle: 'Craft Suite Presentation', body: 'Built locally with CraftWorks Slides', notes: 'Title slide' },
          { title: 'The Problem & Opportunity', subtitle: 'Why local-first tools win', body: '• Zero subscriptions\n• Instant speed on home LAN\n• Full ownership of your data', notes: 'Explain core value' },
          { title: 'Next Steps', subtitle: 'Roadmap & Action Plan', body: '• Prototype & test\n• Integrate with Craft Launcher\n• Share with the community', notes: 'Closing' },
        ],
      }),
    },
  ];

  const state = {
    embed: params.get('embed') === '1',
    single: params.get('single') === '1',
    card: params.get('card') === '1',
    readonly: params.get('readonly') === '1' || params.get('view') === '1',
    locked: params.get('locked') === '1',
    scaleOverride: params.get('scale') ? (params.get('scale') === 'auto' ? 'auto' : Number(params.get('scale'))) : null,
    initSlide: params.get('slide') != null ? Number(params.get('slide')) : null,
    initScrollY: params.get('scrollY') != null ? Number(params.get('scrollY')) : null,
    sessionId: params.get('session') || ('S-' + Math.random().toString(36).slice(2, 6).toUpperCase()),
    activeMod: params.get('mode') || 'hub',
    docs: [],
    activeDocId: null,
    zoom: 100,
    dirty: false,
    modules: {},
  };

  function loadAll() {
    // Item 4: In embed/frame mode, NEVER read or write the user's saved craftworks-docs-v1 localStorage!
    if (!state.embed) {
      try {
        const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
        if (Array.isArray(saved) && saved.length) {
          state.docs = saved;
          state.activeDocId = saved[0].id;
        }
      } catch {}
    }
    if (!state.docs.length) {
      const initialMod = ['word', 'sheet', 'graph', 'notepad', 'slides', 'image', 'viewer'].includes(state.activeMod) ? state.activeMod : 'word';
      const d = defaultDoc(initialMod);
      state.docs = [d];
      state.activeDocId = d.id;
    }
    try {
      if (localStorage.getItem(THEME_KEY) === 'dark') document.documentElement.classList.add('dark');
    } catch {}
  }

  /* --- Security: Strict Same-Origin + Allowlisted ?host= postMessage & DOM HTML Sanitizer --- */
  const EXTRA_ALLOWED_HOSTS = new Set([
    'https://xoxide101.github.io',
    'http://192.168.43.8',
    'https://www.isfx.net',
  ]);
  let parentOrigin = null;

  function allowedHostOrigins() {
    const set = new Set();
    if (typeof location !== 'undefined' && location.origin && location.origin !== 'null') {
      set.add(location.origin);
    }
    const hostParam = params.get('host');
    if (hostParam && EXTRA_ALLOWED_HOSTS.has(hostParam)) {
      set.add(hostParam);
    }
    return set;
  }

  function isTrustedParent(event) {
    if (!event || event.source !== window.parent) return false;
    const allowed = allowedHostOrigins();
    if (!allowed.has(event.origin)) return false;
    if (!parentOrigin) parentOrigin = event.origin;
    return event.origin === parentOrigin;
  }

  function postToParent(payload) {
    const target = parentOrigin || (typeof location !== 'undefined' && location.origin !== 'null' ? location.origin : null);
    if (!target || !window.parent || window.parent === window) return;
    try { window.parent.postMessage(payload, target); } catch {}
  }

  function sanitizeHtml(rawHtml) {
    const input = String(rawHtml || '');
    if (!input) return '';
    if (typeof DOMParser === 'undefined') {
      // Fallback regex strip when DOMParser is unavailable
      return input
        .replace(/<(script|iframe|object|embed|style|link|meta|base|form)[\s\S]*?<\/\1>/gi, '')
        .replace(/<(script|iframe|object|embed|link|meta|base)[^>]*>/gi, '')
        .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/(href|src)\s*=\s*["']?\s*(?:javascript|vbscript):[^"'\s>]*/gi, '$1="#"');
    }
    const doc = new DOMParser().parseFromString(input, 'text/html');
    const BLOCKED_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'APPLET', 'BASE', 'META', 'LINK', 'STYLE', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'TEMPLATE', 'SVG', 'MATH', 'AUDIO', 'VIDEO', 'SOURCE']);
    const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster', 'background']);
    const SAFE_URL = /^(?:https?:|mailto:|tel:|#|\/|\.\/|\.\.\/|blob:|data:image\/(?:png|jpe?g|gif|webp|bmp|avif);base64,)/i;

    const cleanNode = (node) => {
      const children = [...node.childNodes];
      for (const ch of children) {
        if (ch.nodeType === 8) { ch.remove(); continue; } // comments
        if (ch.nodeType !== 1) continue;
        const tag = (ch.tagName || '').toUpperCase();
        if (BLOCKED_TAGS.has(tag)) { ch.remove(); continue; }
        const attrs = [...ch.attributes];
        for (const a of attrs) {
          const name = a.name.toLowerCase();
          const val = (a.value || '').trim();
          if (name.startsWith('on') || name === 'srcdoc' || name === 'srcset') {
            ch.removeAttribute(a.name);
            continue;
          }
          if (URL_ATTRS.has(name)) {
            const norm = val.replace(/[\u0000-\u0020]+/g, '');
            if (norm && !SAFE_URL.test(norm)) ch.removeAttribute(a.name);
          } else if (name === 'style') {
            if (/expression\s*\(|url\s*\(\s*['"]?\s*javascript:|@import|behavior\s*:/i.test(val)) {
              ch.removeAttribute(a.name);
            }
          }
        }
        cleanNode(ch);
      }
    };
    cleanNode(doc.body);
    return doc.body.innerHTML;
  }

  function saveAll(silent) {
    // Item 4: Never write to STORE_KEY when running embedded in a host frame (host owns storage)
    if (!state.embed) {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(state.docs.slice(0, 30))); } catch {}
    }
    state.dirty = false;
    const dot = document.getElementById('cwDirty');
    if (dot) dot.classList.remove('on');
    if (state.embed) {
      postToParent({ type: 'cw:save', doc: getActiveDoc() });
    }
    if (!silent) toast(state.embed ? 'Sent to host' : 'Saved locally');
  }

  function markDirty() {
    state.dirty = true;
    const d = getActiveDoc();
    if (d) d.updatedAt = Date.now();
    const dot = document.getElementById('cwDirty');
    if (dot) dot.classList.add('on');
    if (state.embed) {
      postToParent({ type: 'cw:change', doc: d });
    }
  }

  function getActiveDoc() {
    return state.docs.find((d) => d.id === state.activeDocId) || state.docs[0] || null;
  }

  function setStatus(left, mid) {
    const l = document.getElementById('cwStatLeft');
    const m = document.getElementById('cwStatMid');
    if (l && left != null) l.textContent = String(left);
    if (m && mid != null) m.textContent = String(mid);
  }

  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById('cwToast');
    if (!el) return;
    el.textContent = String(msg);
    el.style.display = 'block';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2600);
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  /* Compact 1+3 Ribbon Group Builder */
  function buildRibbon(groups) {
    const rib = document.getElementById('cwRibbon');
    if (!rib) return;
    rib.textContent = '';
    groups.forEach((g) => {
      const grp = mk('div', 'cw-rgroup');
      const body = mk('div', 'cw-rbody');
      (g.items || []).forEach((it) => {
        if (it.big) {
          const b = mk('button', 'cw-rbig' + (it.on ? ' on' : ''));
          b.type = 'button';
          if (it.title) b.title = it.title;
          b.append(mk('span', 'ico', it.icon || '★'), mk('span', null, it.label));
          b.onclick = it.onClick;
          body.append(b);
        } else if (it.stack) {
          const st = mk('div', 'cw-rstack');
          it.stack.forEach((s) => {
            if (s.el) { st.append(s.el); return; }
            const b = mk('button', 'cw-rsub' + (s.on ? ' on' : ''), (s.icon ? s.icon + ' ' : '') + s.label);
            b.type = 'button';
            if (s.title) b.title = s.title;
            b.onclick = s.onClick;
            st.append(b);
          });
          body.append(st);
        } else if (it.el) {
          body.append(it.el);
        }
      });
      grp.append(body, mk('div', 'cw-rlabel', g.label || ''));
      rib.append(grp);
    });
  }

  window.CraftWorks = {
    state, mk, uid, defaultDoc, TEMPLATES, loadAll, saveAll, markDirty,
    getActiveDoc, setStatus, toast, downloadFile, buildRibbon, THEME_KEY,
    isTrustedParent, postToParent, tellHost: postToParent,
    sanitizeHtml, cleanHtml: sanitizeHtml,
    registerModule(name, impl) { state.modules[name] = impl; },
  };
})();

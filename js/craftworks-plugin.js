/* CraftWorks Embeddable Plugin SDK (js/craftworks-plugin.js)
   Drop this single script into ANY Craft Suite app (SynCraft, FoodCraft, MoneyCraft,
   FileCraft, NetCraft, FlowCraft) to open a live Word/Spreadsheet/Graphs/Notepad/Slides
   document editor & viewer modal or inline iframe!
   Usage:
     CraftWorksPlugin.openModal({
       mode: 'word', // 'word' | 'sheet' | 'graph' | 'notepad' | 'slides'
       title: 'My Document',
       doc: { html: '<h1>Hello</h1>' }, // or { text: '...' } or { cells: {...} }
       onSave: (updatedDoc) => { console.log('Saved:', updatedDoc); }
     });
*/
(function () {
  'use strict';

  function resolveBaseUrl() {
    if (window.CRAFTWORKS_URL) return window.CRAFTWORKS_URL;
    const scripts = document.getElementsByTagName('script');
    for (let i = scripts.length - 1; i >= 0; i--) {
      const src = scripts[i].src || '';
      if (src.includes('craftworks-plugin.js')) {
        return src.replace(/js\/craftworks-plugin\.js.*$/, 'index.html');
      }
    }
    return '../craftworks/index.html';
  }

  function mount(container, opts = {}) {
    const mode = opts.mode || 'word';
    const base = opts.url || resolveBaseUrl();
    const sep = base.includes('?') ? '&' : '?';
    const isView = opts.viewMode === 'view' || Boolean(opts.readonly);
    const qs = [
      'embed=1',
      'mode=' + encodeURIComponent(mode),
      opts.single !== false ? 'single=1' : '',
      opts.card ? 'card=1' : '',
      opts.scale != null ? 'scale=' + encodeURIComponent(String(opts.scale)) : '',
      typeof opts.slide === 'number' ? 'slide=' + encodeURIComponent(String(opts.slide)) : '',
      typeof opts.scrollY === 'number' ? 'scrollY=' + encodeURIComponent(String(opts.scrollY)) : '',
      isView ? 'view=1' : '',
      opts.locked ? 'locked=1' : '',
      opts.sessionId ? 'session=' + encodeURIComponent(opts.sessionId) : '',
    ].filter(Boolean).join('&');
    const src = `${base}${sep}${qs}`;

    const iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;background:#f3f5f9';
    iframe.setAttribute('allow', 'clipboard-read; clipboard-write; fullscreen');
    container.appendChild(iframe);

    const targetOrigin = new URL(src, window.location.href).origin;

    const onMessage = (e) => {
      if (e.source !== iframe.contentWindow || e.origin !== targetOrigin || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'cw:ready') {
        if (opts.doc || opts.title || opts.pins) {
          iframe.contentWindow.postMessage({
            type: 'cw:load',
            mode,
            title: opts.title,
            viewMode: isView ? 'view' : 'edit',
            single: opts.single !== false,
            sessionId: opts.sessionId,
            scale: opts.scale,
            slide: opts.slide,
            scrollY: opts.scrollY,
            doc: Object.assign({}, opts.doc || {}, opts.pins ? { pins: opts.pins } : {}),
          }, targetOrigin);
        }
        if (typeof opts.onReady === 'function') opts.onReady(api);
      } else if (e.data.type === 'cw:save') {
        if (typeof opts.onSave === 'function') opts.onSave(e.data.doc);
      } else if (e.data.type === 'cw:change') {
        if (typeof opts.onChange === 'function') opts.onChange(e.data.doc);
      } else if (e.data.type === 'cw:pin') {
        if (typeof opts.onPin === 'function') opts.onPin(e.data);
      } else if (e.data.type === 'cw:viewState') {
        if (typeof opts.onViewState === 'function') opts.onViewState(e.data);
      } else if (e.data.type === 'cw:done') {
        if (typeof opts.onSave === 'function' && e.data.doc) opts.onSave(e.data.doc);
        if (typeof opts.onClose === 'function') opts.onClose(e.data.doc);
      }
    };
    window.addEventListener('message', onMessage);

    const api = {
      iframe,
      load(doc, newMode) {
        iframe.contentWindow && iframe.contentWindow.postMessage({ type: 'cw:load', mode: newMode || mode, doc }, targetOrigin);
      },
      setViewMode(vm) {
        iframe.contentWindow && iframe.contentWindow.postMessage({ type: 'cw:setViewMode', viewMode: vm }, targetOrigin);
      },
      setViewState(vs) {
        iframe.contentWindow && iframe.contentWindow.postMessage(Object.assign({ type: 'cw:setViewState' }, vs), targetOrigin);
      },
      requestSave() {
        iframe.contentWindow && iframe.contentWindow.postMessage({ type: 'cw:get' }, targetOrigin);
      },
      destroy() {
        window.removeEventListener('message', onMessage);
        iframe.remove();
      },
    };
    return api;
  }

  function openModal(opts = {}) {
    const back = document.createElement('div');
    back.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.62);display:flex;align-items:center;justify-content:center;padding:16px';
    const box = document.createElement('div');
    box.style.cssText = 'width:min(1140px,96vw);height:min(820px,92vh);border-radius:12px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.45);background:#eef1f5;display:flex;flex-direction:column';
    back.appendChild(box);
    document.body.appendChild(back);

    let inst = null;
    const close = () => {
      document.removeEventListener('keydown', onKey);
      if (inst) inst.destroy();
      back.remove();
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });

    inst = mount(box, Object.assign({}, opts, {
      onClose(doc) {
        if (typeof opts.onClose === 'function') opts.onClose(doc);
        close();
      },
    }));
    return { close, api: inst };
  }

  window.CraftWorksPlugin = { mount, openModal };
})();

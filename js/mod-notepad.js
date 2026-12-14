/* CraftWorks Module: Notepad (Plain-Text, Code & Markdown Editor) */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  function simpleMarkdown(md) {
    const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const lines = String(md || '').split(/\r?\n/);
    let html = '', inUl = false;
    lines.forEach((raw) => {
      let line = esc(raw);
      line = line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/`([^`]+)`/g, '<code style="background:#e2e8f0;padding:1px 4px;border-radius:4px">$1</code>');
      if (/^###\s+/.test(raw)) { if (inUl) { html += '</ul>'; inUl = false; } html += `<h3>${line.replace(/^###\s+/, '')}</h3>`; }
      else if (/^##\s+/.test(raw)) { if (inUl) { html += '</ul>'; inUl = false; } html += `<h2>${line.replace(/^##\s+/, '')}</h2>`; }
      else if (/^#\s+/.test(raw)) { if (inUl) { html += '</ul>'; inUl = false; } html += `<h1>${line.replace(/^#\s+/, '')}</h1>`; }
      else if (/^\s*[-*]\s+/.test(raw)) {
        if (!inUl) { html += '<ul>'; inUl = true; }
        html += `<li>${line.replace(/^\s*[-*]\s+/, '').replace(/^\[x\]\s*/i, '☑ ').replace(/^\[\s\]\s*/, '☐ ')}</li>`;
      } else {
        if (inUl) { html += '</ul>'; inUl = false; }
        html += line.trim() ? `<p>${line}</p>` : '<br>';
      }
    });
    if (inUl) html += '</ul>';
    return html;
  }

  function renderNotepad(doc, host) {
    const { mk, markDirty, setStatus, toast, buildRibbon, downloadFile, state } = CW;

    const wrap = mk('div', 'cw-np-wrap');
    const gutter = mk('div', 'cw-np-gutter');
    const ed = mk('textarea', 'cw-np-ed');
    ed.value = doc.text || '';
    ed.readOnly = Boolean(state.readonly);
    ed.spellcheck = false;
    ed.style.whiteSpace = doc.wrap === false ? 'pre' : 'pre-wrap';
    ed.style.fontSize = Math.round(13.5 * ((state.zoom || 100) / 100)) + 'px';

    const prev = mk('div', 'cw-np-prev');
    prev.style.display = doc.preview ? 'block' : 'none';

    wrap.append(gutter, ed, prev);
    host.append(wrap);

    function sync() {
      const lines = ed.value.split('\n');
      gutter.textContent = lines.map((_, i) => i + 1).join('\n');
      gutter.scrollTop = ed.scrollTop;
      const words = ed.value.trim() ? ed.value.trim().split(/\s+/).length : 0;
      setStatus(`Notepad · ${lines.length} lines · ${words} words · ${ed.value.length} chars`, doc.preview ? 'Markdown Split' : (doc.wrap === false ? 'No Wrap' : 'Word Wrap'));
      if (doc.preview) prev.innerHTML = simpleMarkdown(ed.value);
    }

    ed.addEventListener('input', () => { doc.text = ed.value; markDirty(); sync(); });
    ed.addEventListener('scroll', () => { gutter.scrollTop = ed.scrollTop; });

    const transformLines = (fn, msg) => {
      ed.value = fn(ed.value.split('\n')).join('\n');
      doc.text = ed.value; markDirty(); sync();
      if (msg) toast(msg);
    };

    function rebuildRibbon() {
      buildRibbon([
        {
          label: 'View',
          items: [
            { big: true, icon: '👁', label: 'MD Preview', on: !!doc.preview, onClick: () => { doc.preview = !doc.preview; prev.style.display = doc.preview ? 'block' : 'none'; sync(); rebuildRibbon(); } },
            { stack: [
              { icon: '↩', label: 'Word Wrap', on: doc.wrap !== false, onClick: () => { doc.wrap = doc.wrap === false; ed.style.whiteSpace = doc.wrap ? 'pre-wrap' : 'pre'; sync(); rebuildRibbon(); } },
              { icon: '🕒', label: 'Timestamp', onClick: () => { const ts = new Date().toLocaleString(); ed.value += (ed.value && !ed.value.endsWith('\n') ? '\n' : '') + ts + '\n'; doc.text = ed.value; markDirty(); sync(); } },
              { icon: '📋', label: 'Copy All', onClick: () => navigator.clipboard && navigator.clipboard.writeText(ed.value).then(() => toast('Copied text')) },
            ] },
          ],
        },
        {
          label: 'Text Tools',
          items: [
            { big: true, icon: '🔍', label: 'Replace', onClick: () => {
              const f = prompt('Find:'); if (!f) return;
              const r = prompt(`Replace "${f}" with:`, ''); if (r == null) return;
              ed.value = ed.value.split(f).join(r); doc.text = ed.value; markDirty(); sync(); toast('Replaced');
            } },
            { stack: [
              { icon: '⇅', label: 'Sort A–Z', onClick: () => transformLines((ls) => ls.slice().sort((a, b) => a.localeCompare(b)), 'Sorted lines A–Z') },
              { icon: '🧹', label: 'Dedupe Lines', onClick: () => transformLines((ls) => [...new Set(ls)], 'Removed duplicate lines') },
              { icon: 'Aa', label: 'Trim Blanks', onClick: () => transformLines((ls) => ls.filter((x) => x.trim() !== ''), 'Removed blank lines') },
            ] },
          ],
        },
        {
          label: 'Export',
          items: [
            { big: true, icon: '⬇', label: 'Save .txt', onClick: () => downloadFile((doc.title || 'notes').replace(/\.(txt|md)$/i, '') + '.txt', ed.value, 'text/plain') },
            { stack: [
              { icon: '📝', label: 'Save .md', onClick: () => downloadFile((doc.title || 'notes').replace(/\.(txt|md)$/i, '') + '.md', ed.value, 'text/markdown') },
              { icon: '🖨', label: 'Print', onClick: () => window.print() },
              { icon: '📤', label: 'Send to Word', onClick: () => {
                const wDoc = CW.defaultDoc('word', (doc.title || 'Notes').replace(/\.(txt|md)$/i, ''));
                wDoc.html = simpleMarkdown(ed.value);
                CW.state.docs.push(wDoc);
                CW.state.activeDocId = wDoc.id;
                CW.openModule('word');
                toast('Converted to Word document');
              } },
            ] },
          ],
        },
      ]);
    }

    rebuildRibbon();
    sync();
    return {
      onZoom(z) { ed.style.fontSize = Math.round(13.5 * (z / 100)) + 'px'; },
    };
  }

  CW.registerModule('notepad', renderNotepad);
})();

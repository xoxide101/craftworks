/* CraftWorks Module: Word Processor (WYSIWYG Paper Editor) */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  function renderWord(doc, host) {
    const { mk, markDirty, setStatus, toast, buildRibbon, downloadFile, state } = CW;

    const wrap = mk('div', 'cw-word-wrap');
    wrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:10px;width:100%;min-height:100%;padding:14px 16px 36px;box-sizing:border-box';

    // Inline non-blocking Word Find & Replace bar (sticky inside workspace so never occluded)
    const findBar = mk('div', 'cw-word-find');
    findBar.style.cssText = 'display:none;position:sticky;top:6px;z-index:20;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 10px;background:var(--cw-panel,#fff);border:1px solid var(--cw-accent,#077568);border-radius:6px;width:min(760px,96%);box-shadow:0 4px 14px rgba(15,23,42,0.14)';
    const fInp = mk('input', 'cw-rsel'); fInp.placeholder = 'Find in document…'; fInp.style.minWidth = '160px';
    const rInp = mk('input', 'cw-rsel'); rInp.placeholder = 'Replace with…'; rInp.style.minWidth = '160px';
    const fStat = mk('span', null, ''); fStat.style.cssText = 'font-size:11px;color:var(--cw-muted,#64748b)';
    const bRepAll = mk('button', 'cw-rsub', 'Replace All'); bRepAll.type = 'button';
    const bFClose = mk('button', 'cw-rsub', '✕'); bFClose.type = 'button';
    const updateFindCount = () => {
      const q = fInp.value;
      if (!q) { fStat.textContent = ''; return; }
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const m = (paper.innerText || '').match(rx);
      fStat.textContent = `${m ? m.length : 0} match(es)`;
    };
    fInp.oninput = updateFindCount;
    bRepAll.onclick = () => {
      const q = fInp.value; if (!q) return;
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const hits = ((paper.innerText || '').match(rx) || []).length;
      doc.html = CW.sanitizeHtml(paper.innerHTML.replace(rx, rInp.value));
      paper.innerHTML = doc.html;
      markDirty(); updateStats(); updateFindCount(); renderOutline();
      toast(hits ? `Replaced ${hits} occurrence(s) of "${q}".` : 'No matches found.');
    };
    bFClose.onclick = () => { findBar.style.display = 'none'; };
    findBar.append(fInp, rInp, bRepAll, fStat, bFClose);

    // Word Stage Row: optional Outline Navigation Pane + Paper
    const stageRow = mk('div', 'cw-word-stage');
    stageRow.style.cssText = 'display:flex;gap:12px;align-items:flex-start;justify-content:center;width:100%';

    const outline = mk('aside', 'cw-word-outline');
    outline.style.cssText = 'display:none;width:210px;flex-shrink:0;background:var(--cw-panel,#fff);border:1px solid var(--cw-line,#cbd5e1);border-radius:6px;padding:8px 10px;max-height:70vh;overflow:auto;position:sticky;top:12px;font-size:12px';

    const paper = mk('div', 'cw-paper');
    paper.contentEditable = state.readonly ? 'false' : 'true';
    paper.spellcheck = true;
    paper.innerHTML = CW.sanitizeHtml(doc.html || '<p></p>');
    paper.style.transform = `scale(${(state.zoom || 100) / 100})`;
    if (doc.lineHeight) paper.style.lineHeight = String(doc.lineHeight);
    if (doc.columns && doc.columns > 1) { paper.style.columnCount = String(doc.columns); paper.style.columnGap = '24px'; }

    function renderOutline() {
      if (outline.style.display === 'none') return;
      outline.innerHTML = '<div style="font-weight:700;font-size:11px;text-transform:uppercase;color:var(--cw-muted,#64748b);margin-bottom:6px">Navigation Outline</div>';
      const heads = paper.querySelectorAll('h1, h2, h3');
      if (!heads.length) {
        const empty = mk('div', null, 'Add Heading 1 / Heading 2 to navigate sections.');
        empty.style.cssText = 'font-size:11px;color:var(--cw-muted,#64748b)';
        outline.append(empty);
        return;
      }
      heads.forEach((h) => {
        const lvl = Number(h.tagName.slice(1)) || 1;
        const b = mk('button', 'cw-rsub', (h.textContent || '(Heading)').trim().slice(0, 32));
        b.type = 'button';
        b.style.cssText = `display:block;width:100%;text-align:left;margin:2px 0;padding:3px 6px 3px ${6 + (lvl - 1) * 10}px;border:0;background:transparent;cursor:pointer;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap`;
        b.onclick = () => { h.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
        outline.append(b);
      });
    }

    stageRow.append(outline, paper);
    wrap.append(findBar, stageRow);
    host.append(wrap);

    const exec = (cmd, val) => {
      paper.focus();
      try { document.execCommand(cmd, false, val); } catch {}
      doc.html = paper.innerHTML;
      markDirty();
      updateStats();
    };

    function updateStats() {
      const txt = (paper.innerText || '').trim();
      const words = txt ? txt.split(/\s+/).length : 0;
      const chars = txt.length;
      const pages = Math.max(1, Math.ceil(words / 450));
      setStatus(`Word · ${words.toLocaleString()} words · ${chars.toLocaleString()} chars`, `~${pages} page${pages > 1 ? 's' : ''}`);
    }

    paper.addEventListener('input', () => {
      doc.html = paper.innerHTML;
      markDirty();
      updateStats();
      renderOutline();
    });

    function insertTOC() {
      const heads = [...paper.querySelectorAll('h1, h2, h3')];
      if (!heads.length) { toast('Add Heading 1 or Heading 2 sections first to generate a Table of Contents.'); return; }
      const items = heads.map((h, i) => {
        const lvl = Number(h.tagName.slice(1)) || 1;
        const pad = (lvl - 1) * 14;
        return `<li style="margin-left:${pad}px">${i + 1}. ${(h.textContent || 'Section').replace(/</g, '&lt;')}</li>`;
      }).join('');
      const tocHtml = `<div class="cw-toc" style="border:1px solid #0d9488;border-radius:6px;padding:10px 14px;margin:0 0 14px;background:#f0fdfa"><strong style="color:#077568;font-size:13px">Table of Contents</strong><ul style="margin:6px 0 0;padding-left:16px;list-style:none">${items}</ul></div>`;
      doc.html = CW.sanitizeHtml(tocHtml + paper.innerHTML);
      paper.innerHTML = doc.html;
      markDirty(); updateStats(); renderOutline();
      toast(`Generated Table of Contents (${heads.length} heading(s)).`);
    }

    function changeSelectionCase(mode) {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) { toast('Select text first to change case.'); return; }
      const txt = sel.toString();
      const next = mode === 'upper' ? txt.toUpperCase() : mode === 'lower' ? txt.toLowerCase() : txt.replace(/\b\w/g, (c) => c.toUpperCase());
      exec('insertText', next);
    }

    // Font & size selects
    const fontSel = mk('select', 'cw-rsel');
    ['Georgia', 'Segoe UI', 'Arial', 'Times New Roman', 'Verdana', 'Consolas'].forEach((f) => {
      const o = mk('option', null, f); o.value = f; fontSel.append(o);
    });
    fontSel.onchange = () => exec('fontName', fontSel.value);

    const sizeSel = mk('select', 'cw-rsel');
    [['2', '10 pt'], ['3', '12 pt'], ['4', '14 pt'], ['5', '18 pt'], ['6', '24 pt'], ['7', '32 pt']].forEach(([v, l]) => {
      const o = mk('option', null, l); o.value = v; if (v === '3') o.selected = true; sizeSel.append(o);
    });
    sizeSel.onchange = () => exec('fontSize', sizeSel.value);

    const foreCol = mk('input', 'cw-rcolor'); foreCol.type = 'color'; foreCol.value = '#111827'; foreCol.title = 'Text Color';
    foreCol.oninput = () => exec('foreColor', foreCol.value);
    const hiliteCol = mk('input', 'cw-rcolor'); hiliteCol.type = 'color'; hiliteCol.value = '#fef08a'; hiliteCol.title = 'Highlight Color';
    hiliteCol.oninput = () => exec('hiliteColor', hiliteCol.value);

    const fontRow = mk('div', 'cw-rrow'); fontRow.append(fontSel, sizeSel);
    const fmtRow = mk('div', 'cw-rrow');
    [
      ['B', 'bold', 'Bold (Ctrl+B)'],
      ['I', 'italic', 'Italic (Ctrl+I)'],
      ['U', 'underline', 'Underline (Ctrl+U)'],
      ['S', 'strikeThrough', 'Strikethrough'],
      ['x²', 'superscript', 'Superscript'],
      ['x₂', 'subscript', 'Subscript'],
    ].forEach(([lbl, cmd, tip]) => {
      const b = mk('button', 'cw-rsub', lbl);
      b.type = 'button'; b.title = tip;
      if (lbl === 'B') b.style.fontWeight = '900';
      if (lbl === 'I') b.style.fontStyle = 'italic';
      if (lbl === 'U') b.style.textDecoration = 'underline';
      b.onclick = () => exec(cmd);
      fmtRow.append(b);
    });
    fmtRow.append(foreCol, hiliteCol);

    buildRibbon([
      {
        label: 'Clipboard',
        items: [
          { big: true, icon: '📋', label: 'Paste', onClick: () => navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText().then((t) => exec('insertText', t)).catch(() => exec('paste')) : exec('paste') },
          { stack: [
            { icon: '✂️', label: 'Cut', onClick: () => exec('cut') },
            { icon: '📄', label: 'Copy', onClick: () => exec('copy') },
            { icon: '🧹', label: 'Clear Fmt', onClick: () => exec('removeFormat') },
          ] },
        ],
      },
      {
        label: 'Font',
        items: [{ stack: [{ el: fontRow }, { el: fmtRow }] }],
      },
      {
        label: 'Paragraph',
        items: [
          { big: true, icon: '≡', label: 'Align', onClick: () => exec('justifyLeft') },
          { stack: [
            { icon: '⬅', label: 'Left / Ctr', onClick: () => exec('justifyCenter') },
            { icon: '➡', label: 'Right', onClick: () => exec('justifyRight') },
            { icon: '•', label: 'Bullets / 1.', onClick: () => exec('insertUnorderedList') },
          ] },
          { stack: [
            { icon: 'H1', label: 'Heading 1', onClick: () => { exec('formatBlock', 'H1'); renderOutline(); } },
            { icon: 'H2', label: 'Heading 2', onClick: () => { exec('formatBlock', 'H2'); renderOutline(); } },
            { icon: '¶', label: 'Normal', onClick: () => { exec('formatBlock', 'P'); renderOutline(); } },
          ] },
          { stack: [
            { icon: '↦', label: 'Indent / Out', onClick: () => exec('indent') },
            { icon: '↕', label: 'Spacing 1.5×', onClick: () => { doc.lineHeight = doc.lineHeight === 1.5 ? 1.15 : 1.5; paper.style.lineHeight = String(doc.lineHeight); markDirty(); toast(`Line spacing: ${doc.lineHeight}×`); } },
            { icon: 'Aa', label: 'UPPER Case', onClick: () => changeSelectionCase('upper') },
          ] },
        ],
      },
      {
        label: 'Insert & Layout',
        items: [
          { big: true, icon: '⊞', label: 'Table', onClick: () => {
            const cols = Math.max(1, Math.min(8, Number(prompt('Columns (1-8):', '3')) || 3));
            const rows = Math.max(1, Math.min(12, Number(prompt('Rows (1-12):', '3')) || 3));
            let html = '<table><tr>' + Array.from({ length: cols }, (_, i) => `<th>Header ${i + 1}</th>`).join('') + '</tr>';
            for (let r = 1; r < rows; r++) html += '<tr>' + Array.from({ length: cols }, () => '<td>&nbsp;</td>').join('') + '</tr>';
            html += '</table><p></p>';
            exec('insertHTML', html);
          } },
          { stack: [
            { icon: '📑', label: 'Auto TOC', onClick: insertTOC },
            { icon: '⤓', label: 'Page Break', onClick: () => exec('insertHTML', '<div style="page-break-after:always;border-top:2px dashed #94a3b8;margin:18px 0;text-align:center;font-size:10px;color:#64748b">Page Break</div><p></p>') },
            { icon: '💬', label: 'Comment', onClick: () => { const c = prompt('Review comment:', 'Review this section'); if (c) exec('insertHTML', `<span style="background:#fef3c7;border-left:3px solid #d97706;padding:1px 6px;font-size:12px;color:#78350f">[Comment: ${c.replace(/</g, '&lt;')}]</span> `); } },
          ] },
          { stack: [
            { icon: '☰', label: 'Outline Pane', onClick: () => { outline.style.display = outline.style.display === 'none' ? 'block' : 'none'; renderOutline(); } },
            { icon: '▥', label: 'Columns (1/2)', onClick: () => { doc.columns = doc.columns === 2 ? 1 : 2; paper.style.columnCount = doc.columns > 1 ? '2' : ''; paper.style.columnGap = doc.columns > 1 ? '24px' : ''; markDirty(); toast(`Layout: ${doc.columns} column(s)`); } },
            { icon: '📅', label: 'Date / Line', onClick: () => exec('insertText', new Date().toLocaleDateString()) },
          ] },
        ],
      },
      {
        label: 'Tools & Export',
        items: [
          { big: true, icon: '🖨', label: 'Print PDF', onClick: () => window.print() },
          { stack: [
            { icon: '🔍', label: 'Find & Replace', onClick: () => { findBar.style.display = findBar.style.display === 'none' ? 'flex' : 'none'; if (findBar.style.display === 'flex') fInp.focus(); } },
            { icon: '🌐', label: 'Export HTML', onClick: () => downloadFile((doc.title || 'document') + '.html', `<!doctype html><html><head><meta charset="utf-8"><title>${doc.title}</title><style>body{max-width:780px;margin:32px auto;font:15px/1.6 Georgia,serif;padding:0 18px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 8px}</style></head><body>${paper.innerHTML}</body></html>`, 'text/html') },
            { icon: '📄', label: 'Export .rtf', onClick: () => {
              if (window.CraftDocs && typeof window.CraftDocs.save === 'function') {
                window.CraftDocs.save(paper.innerHTML, 'rtf', doc.title || 'document');
                toast('Exported .rtf via CraftDocs');
              } else {
                downloadFile((doc.title || 'document') + '.doc', `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'><head><meta charset='utf-8'></head><body>${paper.innerHTML}</body></html>`, 'application/msword');
              }
            } },
            { icon: '📝', label: 'Export .doc', onClick: () => downloadFile((doc.title || 'document') + '.doc', `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'><head><meta charset='utf-8'></head><body>${paper.innerHTML}</body></html>`, 'application/msword') },
          ] },
        ],
      },
    ]);

    updateStats();
    return {
      onZoom(z) { paper.style.transform = `scale(${z / 100})`; },
      undo() { exec('undo'); },
      redo() { exec('redo'); },
    };
  }

  CW.registerModule('word', renderWord);
})();

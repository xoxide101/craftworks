/* CraftWorks Module: Word Processor (WYSIWYG Paper Editor) */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  function renderWord(doc, host) {
    const { mk, markDirty, setStatus, toast, buildRibbon, downloadFile, state } = CW;

    const wrap = mk('div', 'cw-word-wrap');
    const paper = mk('div', 'cw-paper');
    paper.contentEditable = state.readonly ? 'false' : 'true';
    paper.spellcheck = true;
    paper.innerHTML = CW.sanitizeHtml(doc.html || '<p></p>');
    paper.style.transform = `scale(${(state.zoom || 100) / 100})`;
    wrap.append(paper);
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
    });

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
            { icon: 'H1', label: 'Heading 1', onClick: () => exec('formatBlock', 'H1') },
            { icon: 'H2', label: 'Heading 2', onClick: () => exec('formatBlock', 'H2') },
            { icon: '¶', label: 'Normal', onClick: () => exec('formatBlock', 'P') },
          ] },
        ],
      },
      {
        label: 'Insert',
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
            { icon: '🔢', label: 'Numbered List', onClick: () => exec('insertOrderedList') },
            { icon: '➖', label: 'Divider Line', onClick: () => exec('insertHorizontalRule') },
            { icon: '📅', label: 'Date Stamp', onClick: () => exec('insertText', new Date().toLocaleDateString()) },
          ] },
        ],
      },
      {
        label: 'Tools & Export',
        items: [
          { big: true, icon: '🖨', label: 'Print PDF', onClick: () => window.print() },
          { stack: [
            { icon: '🔍', label: 'Find & Replace', onClick: () => {
              const find = prompt('Find text:');
              if (!find) return;
              const rep = prompt(`Replace "${find}" with:`, '');
              if (rep == null) return;
              doc.html = CW.sanitizeHtml(paper.innerHTML.split(find).join(rep));
              paper.innerHTML = doc.html;
              markDirty(); updateStats();
              toast(`Replaced "${find}"`);
            } },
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

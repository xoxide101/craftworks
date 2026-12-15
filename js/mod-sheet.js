/* CraftWorks Module: Spreadsheet (Formula Engine: SUM, AVG, MIN, MAX, COUNT, IF, CSV & Graph Bridge) */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  const F = window.CraftWorksFormula;
  const colName = F.colName;
  const parseRef = F.parseRef;
  const evalCell = F.evalCell;

  function formatVal(val, st) {
    if (typeof val !== 'number') return String(val == null ? '' : val);
    const fmt = st && st.fmt;
    if (fmt === 'currency') return '$' + val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (fmt === 'percent') return (val * 100).toFixed(1) + '%';
    if (fmt === 'fixed') return val.toFixed(2);
    return Number.isInteger(val) ? String(val) : String(Math.round(val * 10000) / 10000);
  }

  function renderSheet(doc, host) {
    const { mk, markDirty, setStatus, toast, buildRibbon, downloadFile, state } = CW;
    if (!doc.cells) doc.cells = {};
    if (!doc.styles) doc.styles = {};
    doc.rows = doc.rows || 30;
    doc.cols = doc.cols || 12;

    let selR = 0, selC = 0;
    let freezeTop = !!doc.freezeTop;
    let showFormulas = false;
    let condFmt = !!doc.condFmt;
    let filterText = '';
    const addrOf = (r, c) => colName(c) + (r + 1);

    const wrap = mk('div', 'cw-sh-wrap');
    const fxBar = mk('div', 'cw-fxbar');
    const fxAddr = mk('div', 'cw-fx-addr', 'A1');
    const fxLbl = mk('span', null, 'fx');
    fxLbl.style.cssText = 'font-style:italic;font-weight:700;color:var(--cw-muted)';
    const fxInp = mk('input', 'cw-fx-inp');
    fxInp.placeholder = 'Enter value or Excel formula (=SUM, =VLOOKUP, =SUMIF, =COUNTIF, =IF, =PMT, =ROUND)';
    fxInp.readOnly = Boolean(state.readonly);
    const filterInp = mk('input', 'cw-fx-inp');
    filterInp.style.cssText = 'max-width:170px;margin-left:6px';
    filterInp.placeholder = 'Filter rows…';
    filterInp.oninput = () => { filterText = filterInp.value.trim().toLowerCase(); drawGrid(); };
    fxBar.append(fxAddr, fxLbl, fxInp, filterInp);

    const scroll = mk('div', 'cw-grid-scroll');
    const table = mk('table', 'cw-grid');
    scroll.append(table);
    wrap.append(fxBar, scroll);
    host.append(wrap);

    function drawGrid() {
      table.textContent = '';
      const thead = mk('thead');
      const htr = mk('tr');
      htr.append(mk('th', 'rh', ''));
      for (let c = 0; c < doc.cols; c++) htr.append(mk('th', null, colName(c)));
      thead.append(htr);
      table.append(thead);

      const tbody = mk('tbody');
      for (let r = 0; r < doc.rows; r++) {
        // Auto-Filter: keep row 0 (header), filter data rows by text match
        if (filterText && r > 0) {
          let rowStr = '';
          for (let c = 0; c < doc.cols; c++) rowStr += ' ' + String(evalCell(doc.cells, addrOf(r, c)) ?? '');
          if (!rowStr.toLowerCase().includes(filterText)) continue;
        }
        const tr = mk('tr');
        if (freezeTop && r === 0) tr.style.cssText = 'position:sticky;top:24px;z-index:4;background:var(--cw-panel,#fff);box-shadow:0 1px 0 var(--cw-accent,#077568)';
        tr.append(mk('td', 'rh', String(r + 1)));
        for (let c = 0; c < doc.cols; c++) {
          const a = addrOf(r, c);
          const raw = doc.cells[a];
          const val = evalCell(doc.cells, a);
          const st = doc.styles[a] || {};
          const display = showFormulas && typeof raw === 'string' && raw.startsWith('=') ? raw : formatVal(val, st);
          const td = mk('td', 'cell' + (typeof val === 'number' ? ' num' : '') + (r === selR && c === selC ? ' sel' : ''), display);
          if (st.b) td.style.fontWeight = '700';
          if (st.bg) td.style.backgroundColor = st.bg;
          else if (condFmt && r > 0 && typeof val === 'number') {
            if (val < 0) { td.style.backgroundColor = 'rgba(220,38,38,0.14)'; td.style.color = '#b91c1c'; }
            else if (val > 0) { td.style.backgroundColor = 'rgba(13,148,136,0.12)'; td.style.color = '#065f46'; }
          }
          if (st.align) td.style.textAlign = st.align;
          td.dataset.r = String(r);
          td.dataset.c = String(c);
          td.onclick = () => selectCell(r, c);
          td.ondblclick = () => { selectCell(r, c); fxInp.focus(); fxInp.select(); };
          tr.append(td);
        }
        tbody.append(tr);
      }
      table.append(tbody);
      updateFxAndStatus();
    }

    function selectCell(r, c) {
      selR = Math.max(0, Math.min(doc.rows - 1, r));
      selC = Math.max(0, Math.min(doc.cols - 1, c));
      table.querySelectorAll('td.cell.sel').forEach((n) => n.classList.remove('sel'));
      const td = table.querySelector(`td.cell[data-r="${selR}"][data-c="${selC}"]`);
      if (td) td.classList.add('sel');
      updateFxAndStatus();
    }

    function updateFxAndStatus() {
      const a = addrOf(selR, selC);
      fxAddr.textContent = a;
      fxInp.value = doc.cells[a] != null ? String(doc.cells[a]) : '';
      // Compute column stats for quick Works status bar readout
      const nums = [];
      for (let r = 0; r < doc.rows; r++) {
        const v = evalCell(doc.cells, addrOf(r, selC));
        if (typeof v === 'number' && !Number.isNaN(v)) nums.push(v);
      }
      const sum = nums.reduce((s, x) => s + x, 0);
      const avg = nums.length ? sum / nums.length : 0;
      setStatus(`Spreadsheet · Cell ${a}`, nums.length ? `Col ${colName(selC)}: Count ${nums.length} · Sum ${Math.round(sum * 100) / 100} · Avg ${Math.round(avg * 100) / 100}` : `${doc.rows}×${doc.cols} grid`);
    }

    function commitFx() {
      if (state.readonly) return;
      const a = addrOf(selR, selC);
      const v = fxInp.value;
      if (v === '') delete doc.cells[a];
      else doc.cells[a] = v;
      markDirty();
      drawGrid();
    }

    fxInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { commitFx(); selectCell(selR + 1, selC); fxInp.focus(); }
      else if (e.key === 'Tab') { e.preventDefault(); commitFx(); selectCell(selR, selC + 1); fxInp.focus(); }
    });
    fxInp.addEventListener('blur', commitFx);

    function setStyle(patch) {
      const a = addrOf(selR, selC);
      doc.styles[a] = Object.assign({}, doc.styles[a], patch);
      markDirty(); drawGrid();
    }

    function toCsv() {
      const lines = [];
      let maxR = 0, maxC = 0;
      Object.keys(doc.cells).forEach((k) => {
        const p = parseRef(k);
        if (p) { maxR = Math.max(maxR, p.r); maxC = Math.max(maxC, p.c); }
      });
      for (let r = 0; r <= maxR; r++) {
        const row = [];
        for (let c = 0; c <= maxC; c++) {
          const v = String(evalCell(doc.cells, addrOf(r, c)) ?? '');
          row.push(v.includes(',') || v.includes('"') ? '"' + v.replace(/"/g, '""') + '"' : v);
        }
        lines.push(row.join(','));
      }
      return lines.join('\n');
    }

    function sendToGraphs() {
      const lines = ['Label,Value'];
      for (let r = 1; r < doc.rows; r++) {
        const lbl = evalCell(doc.cells, addrOf(r, 0));
        const val = evalCell(doc.cells, addrOf(r, selC === 0 ? 4 : selC));
        if (lbl !== '' && typeof val === 'number') lines.push(`${lbl},${val}`);
      }
      if (lines.length < 2) { toast('Put labels in Col A and numbers in the selected column first.'); return; }
      const gDoc = CW.defaultDoc('graph', (doc.title || 'Sheet') + ' Graph');
      gDoc.chartTitle = doc.title || 'Spreadsheet Chart';
      gDoc.csv = lines.join('\n');
      CW.state.docs.push(gDoc);
      CW.state.activeDocId = gDoc.id;
      CW.openModule('graph');
      toast('Chart created from Spreadsheet!');
    }

    function sortColumn(asc) {
      if (state.readonly) return;
      // Collect non-empty data rows (row 1..doc.rows-1) and sort by selected column
      const rows = [];
      for (let r = 1; r < doc.rows; r++) {
        const rowCells = [], rowStyles = [];
        let hasAny = false;
        for (let c = 0; c < doc.cols; c++) {
          const a = addrOf(r, c);
          if (doc.cells[a] !== undefined && doc.cells[a] !== '') hasAny = true;
          rowCells.push(doc.cells[a]);
          rowStyles.push(doc.styles[a]);
        }
        if (hasAny) rows.push({ key: evalCell(doc.cells, addrOf(r, selC)), cells: rowCells, styles: rowStyles });
      }
      rows.sort((a, b) => {
        const an = typeof a.key === 'number', bn = typeof b.key === 'number';
        const cmp = an && bn ? a.key - b.key : String(a.key ?? '').localeCompare(String(b.key ?? ''), undefined, { numeric: true });
        return asc ? cmp : -cmp;
      });
      for (let r = 1; r < doc.rows; r++) {
        const src = rows[r - 1];
        for (let c = 0; c < doc.cols; c++) {
          const a = addrOf(r, c);
          if (src && src.cells[c] !== undefined) doc.cells[a] = src.cells[c]; else delete doc.cells[a];
          if (src && src.styles[c] !== undefined) doc.styles[a] = src.styles[c]; else delete doc.styles[a];
        }
      }
      markDirty(); drawGrid();
      toast(`Sorted Column ${colName(selC)} ${asc ? 'A→Z' : 'Z→A'}.`);
    }

    function fillDown() {
      if (state.readonly || selR >= doc.rows - 1) return;
      const src = doc.cells[addrOf(selR, selC)];
      if (src == null) return;
      const next = typeof src === 'string' && src.startsWith('=')
        ? src.replace(/\b([A-Z]+)(\d+)\b/g, (_, col, row) => col + (Number(row) + 1))
        : src;
      doc.cells[addrOf(selR + 1, selC)] = next;
      markDirty(); selectCell(selR + 1, selC); drawGrid();
      toast(`Filled down to ${addrOf(selR, selC)}.`);
    }

    buildRibbon([
      {
        label: 'Format',
        items: [
          { big: true, icon: '💲', label: 'Currency', onClick: () => setStyle({ fmt: 'currency' }) },
          { stack: [
            { icon: '𝐁', label: 'Toggle Bold', onClick: () => { const cur = doc.styles[addrOf(selR, selC)] || {}; setStyle({ b: cur.b ? 0 : 1 }); } },
            { icon: '%', label: 'Percent', onClick: () => setStyle({ fmt: 'percent' }) },
            { icon: '🎨', label: 'Cond. Format', onClick: () => { condFmt = !condFmt; doc.condFmt = condFmt; drawGrid(); toast(condFmt ? 'Conditional Formatting ON.' : 'Conditional Formatting OFF.'); } },
          ] },
        ],
      },
      {
        label: 'Formulas',
        items: [
          { big: true, icon: '∑', label: 'AutoSum', onClick: () => {
            const c = colName(selC);
            fxInp.value = `=SUM(${c}2:${c}${Math.max(2, selR)})`;
            commitFx();
          } },
          { stack: [
            { icon: 'x̄', label: '=AVERAGE', onClick: () => { const c = colName(selC); fxInp.value = `=AVERAGE(${c}2:${c}${Math.max(2, selR)})`; commitFx(); } },
            { icon: '🔎', label: '=VLOOKUP', onClick: () => { fxInp.value = '=VLOOKUP(A2,A2:D10,2)'; fxInp.focus(); } },
            { icon: 'Σ?', label: '=SUMIF / =IF', onClick: () => { fxInp.value = '=SUMIF(A2:A10,">0",B2:B10)'; fxInp.focus(); } },
          ] },
          { stack: [
            { icon: 'fx', label: 'Show Formulas', onClick: () => { showFormulas = !showFormulas; drawGrid(); toast(showFormulas ? 'Showing raw formulas.' : 'Showing calculated values.'); } },
            { icon: '↓', label: 'Fill Down', onClick: fillDown },
            { icon: '123', label: 'General', onClick: () => setStyle({ fmt: '' }) },
          ] },
        ],
      },
      {
        label: 'Data & View',
        items: [
          { big: true, icon: '📈', label: 'Make Graph', onClick: sendToGraphs },
          { stack: [
            { icon: 'A↓', label: 'Sort A→Z', onClick: () => sortColumn(true) },
            { icon: 'Z↓', label: 'Sort Z→A', onClick: () => sortColumn(false) },
            { icon: '❄', label: 'Freeze Row 1', onClick: () => { freezeTop = !freezeTop; doc.freezeTop = freezeTop; drawGrid(); toast(freezeTop ? 'Top row frozen.' : 'Top row unfrozen.'); } },
          ] },
          { stack: [
            { icon: '+R', label: '+5 Rows', onClick: () => { doc.rows += 5; markDirty(); drawGrid(); } },
            { icon: '+C', label: '+2 Cols', onClick: () => { doc.cols += 2; markDirty(); drawGrid(); } },
            { icon: '🧹', label: 'Clear Cell', onClick: () => { delete doc.cells[addrOf(selR, selC)]; markDirty(); drawGrid(); } },
          ] },
        ],
      },
      {
        label: 'Export',
        items: [
          { big: true, icon: '⬇', label: 'Export CSV', onClick: () => downloadFile((doc.title || 'sheet') + '.csv', toCsv(), 'text/csv') },
          { stack: [
            { icon: '🖨', label: 'Print Sheet', onClick: () => window.print() },
            { icon: '📋', label: 'Copy CSV', onClick: () => navigator.clipboard && navigator.clipboard.writeText(toCsv()).then(() => toast('CSV copied')) },
          ] },
        ],
      },
    ]);

    drawGrid();
    return {
      onZoom(z) { table.style.fontSize = Math.round(12.5 * (z / 100)) + 'px'; },
    };
  }

  CW.registerModule('sheet', renderSheet);
})();

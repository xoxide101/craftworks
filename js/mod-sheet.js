/* CraftWorks Module: Spreadsheet (Formula Engine: SUM, AVG, MIN, MAX, COUNT, IF, CSV & Graph Bridge) */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  const colName = (c) => {
    let s = '', n = c + 1;
    while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  };
  const colIdx = (letters) => {
    let n = 0;
    for (let i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return n - 1;
  };
  const parseRef = (ref) => {
    const m = /^([A-Z]+)(\d+)$/i.exec(String(ref).trim());
    return m ? { c: colIdx(m[1].toUpperCase()), r: Number(m[2]) - 1 } : null;
  };

  function evalCell(cells, addr, seen = new Set()) {
    const raw = cells[addr];
    if (raw == null || raw === '') return '';
    const str = String(raw).trim();
    if (!str.startsWith('=')) {
      const n = Number(str);
      return str !== '' && !Number.isNaN(n) ? n : str;
    }
    if (seen.has(addr)) return '#CYCLE!';
    seen.add(addr);
    try {
      let expr = str.slice(1).trim();

      const getRangeNums = (a, b) => {
        const p1 = parseRef(a), p2 = parseRef(b);
        if (!p1 || !p2) return [];
        const out = [];
        for (let r = Math.min(p1.r, p2.r); r <= Math.max(p1.r, p2.r); r++) {
          for (let c = Math.min(p1.c, p2.c); c <= Math.max(p1.c, p2.c); c++) {
            const v = evalCell(cells, colName(c) + (r + 1), new Set(seen));
            if (typeof v === 'number' && !Number.isNaN(v)) out.push(v);
          }
        }
        return out;
      };

      // Aggregate functions: SUM, AVG/AVERAGE, MIN, MAX, COUNT
      expr = expr.replace(/\b(SUM|AVG|AVERAGE|MIN|MAX|COUNT)\s*\(\s*([A-Z]+\d+)\s*:\s*([A-Z]+\d+)\s*\)/gi, (_, fn, a, b) => {
        const nums = getRangeNums(a, b);
        const f = fn.toUpperCase();
        if (f === 'COUNT') return String(nums.length);
        if (!nums.length) return '0';
        if (f === 'SUM') return String(nums.reduce((s, x) => s + x, 0));
        if (f === 'AVG' || f === 'AVERAGE') return String(nums.reduce((s, x) => s + x, 0) / nums.length);
        if (f === 'MIN') return String(Math.min(...nums));
        if (f === 'MAX') return String(Math.max(...nums));
        return '0';
      });

      // Simple IF(cond, a, b)
      expr = expr.replace(/\bIF\s*\(([^,]+),([^,]+),([^)]+)\)/gi, '(($1)?($2):($3))');

      // Replace cell references with numeric values
      expr = expr.replace(/\b([A-Z]+\d+)\b/g, (_, ref) => {
        const v = evalCell(cells, ref.toUpperCase(), new Set(seen));
        if (typeof v === 'number') return String(v);
        if (v === '') return '0';
        return JSON.stringify(String(v));
      });

      if (/[^0-9+\-*/().,<>=!?: "'&|]/.test(expr)) return '#ERR';
      const val = Function('"use strict";return (' + expr + ')')();
      return typeof val === 'number' && !Number.isFinite(val) ? '#DIV/0!' : val;
    } catch {
      return '#ERR';
    }
  }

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
    const addrOf = (r, c) => colName(c) + (r + 1);

    const wrap = mk('div', 'cw-sh-wrap');
    const fxBar = mk('div', 'cw-fxbar');
    const fxAddr = mk('div', 'cw-fx-addr', 'A1');
    const fxLbl = mk('span', null, 'fx');
    fxLbl.style.cssText = 'font-style:italic;font-weight:700;color:var(--cw-muted)';
    const fxInp = mk('input', 'cw-fx-inp');
    fxInp.placeholder = 'Enter value or formula (e.g. =SUM(E2:E5), =C2*D2, =AVG(E2:E5))';
    fxInp.readOnly = Boolean(state.readonly);
    fxBar.append(fxAddr, fxLbl, fxInp);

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
        const tr = mk('tr');
        tr.append(mk('td', 'rh', String(r + 1)));
        for (let c = 0; c < doc.cols; c++) {
          const a = addrOf(r, c);
          const val = evalCell(doc.cells, a);
          const st = doc.styles[a] || {};
          const td = mk('td', 'cell' + (typeof val === 'number' ? ' num' : '') + (r === selR && c === selC ? ' sel' : ''), formatVal(val, st));
          if (st.b) td.style.fontWeight = '700';
          if (st.bg) td.style.backgroundColor = st.bg;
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

    buildRibbon([
      {
        label: 'Format',
        items: [
          { big: true, icon: '💲', label: 'Currency', onClick: () => setStyle({ fmt: 'currency' }) },
          { stack: [
            { icon: '𝐁', label: 'Toggle Bold', onClick: () => { const cur = doc.styles[addrOf(selR, selC)] || {}; setStyle({ b: cur.b ? 0 : 1 }); } },
            { icon: '%', label: 'Percent', onClick: () => setStyle({ fmt: 'percent' }) },
            { icon: '123', label: 'General', onClick: () => setStyle({ fmt: '' }) },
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
            { icon: 'x̄', label: 'Insert =AVG', onClick: () => { const c = colName(selC); fxInp.value = `=AVG(${c}2:${c}${Math.max(2, selR)})`; commitFx(); } },
            { icon: '↓', label: 'Insert =MIN', onClick: () => { const c = colName(selC); fxInp.value = `=MIN(${c}2:${c}${Math.max(2, selR)})`; commitFx(); } },
            { icon: '↑', label: 'Insert =MAX', onClick: () => { const c = colName(selC); fxInp.value = `=MAX(${c}2:${c}${Math.max(2, selR)})`; commitFx(); } },
          ] },
        ],
      },
      {
        label: 'Grid',
        items: [
          { big: true, icon: '📈', label: 'Make Graph', onClick: sendToGraphs },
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

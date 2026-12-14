/* CraftWorks Standalone Spreadsheet Formula Engine (js/craftworks-formula.js)
   Pure JS, zero DOM dependencies. Usable in browser (window.CraftWorksFormula) or Node (module.exports).
   Supports: =SUM, =AVG / =AVERAGE, =MIN, =MAX, =COUNT, =IF, arithmetic, cell ranges, and #CYCLE loop guard. */
(function (root) {
  'use strict';

  function colName(c) {
    let s = '';
    let n = c + 1;
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function colIdx(letters) {
    let n = 0;
    for (let i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return n - 1;
  }

  function parseRef(ref) {
    const m = /^([A-Z]+)(\d+)$/i.exec(String(ref).trim());
    return m ? { c: colIdx(m[1].toUpperCase()), r: Number(m[2]) - 1 } : null;
  }

  function evalCell(cells, addr, seen) {
    if (!cells || typeof cells !== 'object') return '';
    const key = String(addr || '').toUpperCase();
    const raw = cells[key] !== undefined ? cells[key] : cells[addr];
    if (raw == null || raw === '') return '';
    const str = String(raw).trim();
    if (!str.startsWith('=')) {
      const n = Number(str);
      return str !== '' && !Number.isNaN(n) ? n : str;
    }

    const visited = seen instanceof Set ? seen : new Set();
    if (visited.has(key)) return '#CYCLE';
    visited.add(key);

    try {
      let expr = str.slice(1).trim();
      let cycleHit = false;

      const getRangeNums = (a, b) => {
        const p1 = parseRef(a);
        const p2 = parseRef(b);
        if (!p1 || !p2) return [];
        const out = [];
        for (let r = Math.min(p1.r, p2.r); r <= Math.max(p1.r, p2.r); r++) {
          for (let c = Math.min(p1.c, p2.c); c <= Math.max(p1.c, p2.c); c++) {
            const v = evalCell(cells, colName(c) + (r + 1), new Set(visited));
            if (v === '#CYCLE') { cycleHit = true; return []; }
            if (typeof v === 'number' && !Number.isNaN(v)) out.push(v);
          }
        }
        return out;
      };

      // Aggregate functions: SUM, AVG/AVERAGE, MIN, MAX, COUNT
      expr = expr.replace(/\b(SUM|AVG|AVERAGE|MIN|MAX|COUNT)\s*\(\s*([A-Z]+\d+)\s*:\s*([A-Z]+\d+)\s*\)/gi, (_, fn, a, b) => {
        const nums = getRangeNums(a, b);
        if (cycleHit) return '0';
        const f = fn.toUpperCase();
        if (f === 'COUNT') return String(nums.length);
        if (!nums.length) return '0';
        if (f === 'SUM') return String(nums.reduce((s, x) => s + x, 0));
        if (f === 'AVG' || f === 'AVERAGE') return String(nums.reduce((s, x) => s + x, 0) / nums.length);
        if (f === 'MIN') return String(Math.min(...nums));
        if (f === 'MAX') return String(Math.max(...nums));
        return '0';
      });
      if (cycleHit) return '#CYCLE';

      // Simple IF(cond, a, b)
      expr = expr.replace(/\bIF\s*\(([^,]+),([^,]+),([^)]+)\)/gi, '(($1)?($2):($3))');

      // Replace cell references with their evaluated values
      expr = expr.replace(/\b([A-Z]+\d+)\b/g, (_, ref) => {
        const v = evalCell(cells, ref.toUpperCase(), new Set(visited));
        if (v === '#CYCLE') { cycleHit = true; return '0'; }
        if (typeof v === 'number') return String(v);
        if (v === '') return '0';
        return JSON.stringify(String(v));
      });
      if (cycleHit) return '#CYCLE';

      if (/[^0-9+\-*/().,<>=!?: "'&|]/.test(expr)) return '#ERR';
      const val = Function('"use strict";return (' + expr + ')')();
      return typeof val === 'number' && !Number.isFinite(val) ? '#DIV/0!' : val;
    } catch {
      return '#ERR';
    }
  }

  function evaluate(cells) {
    const out = {};
    if (!cells || typeof cells !== 'object') return out;
    for (const addr of Object.keys(cells)) {
      out[addr] = evalCell(cells, addr);
    }
    return out;
  }

  const api = {
    v: 1,
    evaluate,
    evalCell,
    colName,
    colIdx,
    parseRef,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CraftWorksFormula = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);

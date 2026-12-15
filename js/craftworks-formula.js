/* CraftWorks Standalone Spreadsheet Formula Engine (js/craftworks-formula.js)
   Pure JS, zero DOM dependencies, 100% strict-CSP safe (NO eval / NO new Function).
   Usable in browser (window.CraftWorksFormula) or Node (module.exports).
   Supports Excel-class formulas:
   - Aggregates: SUM, AVG/AVERAGE, MIN, MAX, COUNT, COUNTA, MEDIAN, STDEV, PRODUCT
   - Lookups & Conditional: VLOOKUP, SUMIF, COUNTIF, IF, IFERROR, AND, OR, NOT
   - Math & Finance: ROUND, ABS, SQRT, POWER, MOD, INT, FLOOR, CEIL, PMT
   - Text & Date: LEN, UPPER, LOWER, TRIM, LEFT, RIGHT, CONCAT, TODAY, NOW
   - Ranges, arithmetic, comparisons, and #CYCLE / #DIV/0! guards. */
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

  function matchCriteria(val, rawCrit) {
    const c = String(rawCrit == null ? '' : rawCrit).trim().replace(/^["']|["']$/g, '');
    const cmp = /^(>=|<=|<>|!=|>|<|=)(.*)$/.exec(c);
    if (cmp) {
      const op = cmp[1], rhsRaw = cmp[2].trim();
      const rhsNum = Number(rhsRaw);
      const lhsNum = typeof val === 'number' ? val : Number(val);
      const useNum = rhsRaw !== '' && !Number.isNaN(rhsNum) && !Number.isNaN(lhsNum);
      if (op === '>') return useNum && lhsNum > rhsNum;
      if (op === '<') return useNum && lhsNum < rhsNum;
      if (op === '>=') return useNum && lhsNum >= rhsNum;
      if (op === '<=') return useNum && lhsNum <= rhsNum;
      if (op === '<>' || op === '!=') return useNum ? lhsNum !== rhsNum : String(val).toLowerCase() !== rhsRaw.toLowerCase();
      return useNum ? lhsNum === rhsNum : String(val).toLowerCase() === rhsRaw.toLowerCase();
    }
    const numC = Number(c);
    if (c !== '' && !Number.isNaN(numC) && typeof val === 'number') return val === numC;
    return String(val == null ? '' : val).toLowerCase() === c.toLowerCase();
  }

  // Strict-CSP safe tokenizer & recursive-descent evaluator (zero eval / zero Function)
  function tokenize(src) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"' || ch === "'") {
        const q = ch; i++;
        let s = '';
        while (i < src.length && src[i] !== q) {
          if (src[i] === '\\' && i + 1 < src.length) { s += src[i + 1]; i += 2; }
          else { s += src[i++]; }
        }
        i++; // closing quote
        toks.push({ t: 'str', v: s });
        continue;
      }
      if (/[0-9.]/.test(ch)) {
        let num = '';
        while (i < src.length && /[0-9.]/.test(src[i])) num += src[i++];
        toks.push({ t: 'num', v: Number(num) });
        continue;
      }
      const two = src.slice(i, i + 2);
      if (['>=', '<=', '==', '!=', '<>', '&&', '||'].includes(two)) {
        toks.push({ t: 'op', v: two === '<>' ? '!=' : two });
        i += 2; continue;
      }
      if ('+-*/(),<>!=?:&'.includes(ch)) {
        toks.push({ t: 'op', v: ch === '=' ? '==' : ch });
        i++; continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let id = '';
        while (i < src.length && /[A-Za-z0-9_.:]/.test(src[i])) id += src[i++];
        toks.push({ t: 'id', v: id });
        continue;
      }
      throw new Error('Unexpected char: ' + ch);
    }
    return toks;
  }

  const FNS = {
    IF: (cond, a, b) => (cond ? a : b),
    IFERROR: (val, fb) => ((typeof val === 'string' && val.startsWith('#')) || (typeof val === 'number' && !Number.isFinite(val)) ? fb : val),
    AND: (...a) => a.every(Boolean),
    OR: (...a) => a.some(Boolean),
    NOT: (x) => !x,
    ROUND: (x, d = 0) => { const f = Math.pow(10, Number(d) || 0); return Math.round(Number(x) * f) / f; },
    ABS: (x) => Math.abs(Number(x)),
    SQRT: (x) => Math.sqrt(Number(x)),
    POWER: (x, y) => Math.pow(Number(x), Number(y)),
    MOD: (a, b) => Number(a) % Number(b),
    INT: (x) => Math.floor(Number(x)),
    FLOOR: (x) => Math.floor(Number(x)),
    CEIL: (x) => Math.ceil(Number(x)),
    PMT: (rate, nper, pv) => {
      const r = Number(rate), n = Number(nper), p = Number(pv);
      if (!n) return 0;
      if (!r) return -(p / n);
      const f = Math.pow(1 + r, n);
      return -(p * r * f) / (f - 1);
    },
    LEN: (s) => String(s ?? '').length,
    UPPER: (s) => String(s ?? '').toUpperCase(),
    LOWER: (s) => String(s ?? '').toLowerCase(),
    TRIM: (s) => String(s ?? '').trim(),
    LEFT: (s, n = 1) => String(s ?? '').slice(0, Number(n)),
    RIGHT: (s, n = 1) => String(s ?? '').slice(-Number(n)),
    CONCAT: (...a) => a.map((x) => String(x ?? '')).join(''),
    TODAY: () => new Date().toISOString().slice(0, 10),
    NOW: () => new Date().toLocaleString(),
  };

  function safeEvalExpr(expr) {
    const toks = tokenize(expr);
    let pos = 0;
    const peek = () => toks[pos];
    const next = () => toks[pos++];

    function parseOr() {
      let left = parseAnd();
      while (peek() && peek().t === 'op' && peek().v === '||') { next(); left = Boolean(left) || Boolean(parseAnd()); }
      return left;
    }
    function parseAnd() {
      let left = parseCmp();
      while (peek() && peek().t === 'op' && peek().v === '&&') { next(); left = Boolean(left) && Boolean(parseCmp()); }
      return left;
    }
    function parseCmp() {
      let left = parseAdd();
      while (peek() && peek().t === 'op' && ['==', '!=', '<', '>', '<=', '>='].includes(peek().v)) {
        const op = next().v;
        const right = parseAdd();
        if (op === '==') left = left == right;
        else if (op === '!=') left = left != right;
        else if (op === '<') left = left < right;
        else if (op === '>') left = left > right;
        else if (op === '<=') left = left <= right;
        else if (op === '>=') left = left >= right;
      }
      return left;
    }
    function parseAdd() {
      let left = parseMul();
      while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-' || peek().v === '&')) {
        const op = next().v;
        const right = parseMul();
        if (op === '&') left = String(left ?? '') + String(right ?? '');
        else if (op === '+') left = (typeof left === 'string' || typeof right === 'string') ? String(left) + String(right) : Number(left) + Number(right);
        else left = Number(left) - Number(right);
      }
      return left;
    }
    function parseMul() {
      let left = parseUnary();
      while (peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')) {
        const op = next().v;
        const right = parseUnary();
        left = op === '*' ? Number(left) * Number(right) : Number(left) / Number(right);
      }
      return left;
    }
    function parseUnary() {
      if (peek() && peek().t === 'op' && peek().v === '-') { next(); return -Number(parseUnary()); }
      if (peek() && peek().t === 'op' && peek().v === '+') { next(); return +Number(parseUnary()); }
      if (peek() && peek().t === 'op' && peek().v === '!') { next(); return !parseUnary(); }
      return parsePrimary();
    }
    function parsePrimary() {
      const tk = peek();
      if (!tk) throw new Error('Unexpected end');
      if (tk.t === 'num' || tk.t === 'str') { next(); return tk.v; }
      if (tk.t === 'op' && tk.v === '(') {
        next();
        const v = parseOr();
        if (!peek() || peek().v !== ')') throw new Error('Expected )');
        next();
        return v;
      }
      if (tk.t === 'id') {
        const name = next().v.toUpperCase();
        if (name === 'TRUE') return true;
        if (name === 'FALSE') return false;
        if (peek() && peek().t === 'op' && peek().v === '(') {
          next(); // '('
          const args = [];
          if (!peek() || peek().v !== ')') {
            while (true) {
              args.push(parseOr());
              if (peek() && peek().v === ',') { next(); continue; }
              break;
            }
          }
          if (!peek() || peek().v !== ')') throw new Error('Expected )');
          next();
          if (typeof FNS[name] === 'function') return FNS[name](...args);
          throw new Error('Unknown fn: ' + name);
        }
        throw new Error('Unknown id: ' + name);
      }
      throw new Error('Unexpected token');
    }

    const res = parseOr();
    if (pos < toks.length) throw new Error('Trailing tokens');
    return res;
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

      const getRangeVals = (a, b) => {
        const p1 = parseRef(a), p2 = parseRef(b);
        if (!p1 || !p2) return [];
        const out = [];
        for (let r = Math.min(p1.r, p2.r); r <= Math.max(p1.r, p2.r); r++) {
          for (let c = Math.min(p1.c, p2.c); c <= Math.max(p1.c, p2.c); c++) {
            const v = evalCell(cells, colName(c) + (r + 1), new Set(visited));
            if (v === '#CYCLE') { cycleHit = true; return []; }
            out.push(v);
          }
        }
        return out;
      };
      const getRangeNums = (a, b) => getRangeVals(a, b).filter((v) => typeof v === 'number' && !Number.isNaN(v));

      // VLOOKUP(lookupVal, A1:D10, colIndex [, exact])
      expr = expr.replace(/\bVLOOKUP\s*\(\s*([^,]+)\s*,\s*([A-Z]+\d+)\s*:\s*([A-Z]+\d+)\s*,\s*(\d+)(?:\s*,\s*[^)]+)?\s*\)/gi, (_, keyExpr, a, b, colNumStr) => {
        const p1 = parseRef(a), p2 = parseRef(b);
        const colOffset = Math.max(1, Number(colNumStr) || 1) - 1;
        if (!p1 || !p2) return '"#N/A"';
        const kRaw = keyExpr.trim();
        let needle = kRaw.replace(/^["']|["']$/g, '');
        if (/^[A-Z]+\d+$/i.test(kRaw)) {
          const kv = evalCell(cells, kRaw.toUpperCase(), new Set(visited));
          if (kv === '#CYCLE') { cycleHit = true; return '0'; }
          needle = kv;
        } else if (!Number.isNaN(Number(needle)) && !/^["']/.test(kRaw)) {
          needle = Number(needle);
        }
        const cStart = Math.min(p1.c, p2.c), cEnd = Math.max(p1.c, p2.c);
        const targetCol = cStart + colOffset;
        if (targetCol > cEnd) return '"#REF!"';
        for (let r = Math.min(p1.r, p2.r); r <= Math.max(p1.r, p2.r); r++) {
          const v = evalCell(cells, colName(cStart) + (r + 1), new Set(visited));
          if (v === '#CYCLE') { cycleHit = true; return '0'; }
          if (String(v).toLowerCase() === String(needle).toLowerCase()) {
            const res = evalCell(cells, colName(targetCol) + (r + 1), new Set(visited));
            if (res === '#CYCLE') { cycleHit = true; return '0'; }
            return typeof res === 'number' ? String(res) : JSON.stringify(String(res));
          }
        }
        return '"#N/A"';
      });
      if (cycleHit) return '#CYCLE';

      // SUMIF(range, criteria [, sum_range])
      expr = expr.replace(/\bSUMIF\s*\(\s*([A-Z]+\d+)\s*:\s*([A-Z]+\d+)\s*,\s*([^,)]+)(?:\s*,\s*([A-Z]+\d+)\s*:\s*([A-Z]+\d+))?\s*\)/gi, (_, a, b, crit, sa, sb) => {
        const vals = getRangeVals(a, b);
        const sVals = sa && sb ? getRangeVals(sa, sb) : vals;
        if (cycleHit) return '0';
        let sum = 0;
        for (let i = 0; i < vals.length; i++) {
          if (matchCriteria(vals[i], crit)) {
            const n = typeof sVals[i] === 'number' ? sVals[i] : Number(sVals[i]);
            if (!Number.isNaN(n)) sum += n;
          }
        }
        return String(sum);
      });

      // COUNTIF(range, criteria)
      expr = expr.replace(/\bCOUNTIF\s*\(\s*([A-Z]+\d+)\s*:\s*([A-Z]+\d+)\s*,\s*([^)]+)\)/gi, (_, a, b, crit) => {
        const vals = getRangeVals(a, b);
        if (cycleHit) return '0';
        return String(vals.filter((v) => matchCriteria(v, crit)).length);
      });
      if (cycleHit) return '#CYCLE';

      // Range aggregates
      expr = expr.replace(/\b(SUM|AVG|AVERAGE|MIN|MAX|COUNT|COUNTA|MEDIAN|STDEV|PRODUCT)\s*\(\s*([A-Z]+\d+)\s*:\s*([A-Z]+\d+)\s*\)/gi, (_, fn, a, b) => {
        const f = fn.toUpperCase();
        if (f === 'COUNTA') {
          const vals = getRangeVals(a, b);
          return cycleHit ? '0' : String(vals.filter((v) => v !== '' && v != null).length);
        }
        const nums = getRangeNums(a, b);
        if (cycleHit) return '0';
        if (f === 'COUNT') return String(nums.length);
        if (!nums.length) return '0';
        if (f === 'SUM') return String(nums.reduce((s, x) => s + x, 0));
        if (f === 'PRODUCT') return String(nums.reduce((s, x) => s * x, 1));
        if (f === 'AVG' || f === 'AVERAGE') return String(nums.reduce((s, x) => s + x, 0) / nums.length);
        if (f === 'MIN') return String(Math.min(...nums));
        if (f === 'MAX') return String(Math.max(...nums));
        if (f === 'MEDIAN') {
          const s = nums.slice().sort((x, y) => x - y);
          const m = Math.floor(s.length / 2);
          return String(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
        }
        if (f === 'STDEV') {
          if (nums.length < 2) return '0';
          const mean = nums.reduce((s, x) => s + x, 0) / nums.length;
          const variance = nums.reduce((s, x) => s + (x - mean) * (x - mean), 0) / (nums.length - 1);
          return String(Math.sqrt(variance));
        }
        return '0';
      });
      if (cycleHit) return '#CYCLE';

      // Replace standalone cell references outside quoted strings
      expr = expr.replace(/\b([A-Z]+\d+)\b/g, (full, ref, offset, whole) => {
        const before = whole.slice(0, offset);
        if (((before.match(/"/g) || []).length % 2) === 1) return full;
        const v = evalCell(cells, ref.toUpperCase(), new Set(visited));
        if (v === '#CYCLE') { cycleHit = true; return '0'; }
        if (typeof v === 'number') return String(v);
        if (v === '') return '0';
        return JSON.stringify(String(v));
      });
      if (cycleHit) return '#CYCLE';

      const val = safeEvalExpr(expr);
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
    v: 3,
    evaluate,
    evalCell,
    colName,
    colIdx,
    parseRef,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CraftWorksFormula = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);

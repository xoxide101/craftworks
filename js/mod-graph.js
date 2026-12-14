/* CraftWorks Module: Graphs (Pure-SVG 2D & Multi-Series 3D Chart Studio — 16 Formats)
   3D Formats:
     - bar3d      : Multi-Series 3D Isometric Block/Bar Grid (X × Z depth rows + 3D walls)
     - cyl3d      : Multi-Series 3D Shaded Cylinders
     - cone3d     : Multi-Series 3D Cones on Isometric Grid
     - area3d     : Multi-Series 3D Layered Mountain / Ribbon Area Chart
     - pie3d      : Tilted 3D Extruded Pie Chart
     - pie3d_step : 3D Stepped-Height Pie Chart (slice height scales with value)
     - donut3d    : 3D Extruded Donut Ring
     - hbar3d     : 3D Horizontal Bar Chart
   2D Formats: bar, hbar, line, area, pie, donut, scatter, radar
   Supports multi-column CSV (Label, Series1, Series2, ...), By-Series or Heat-Map coloring,
   3D Depth slider, Save SVG, and 300/600 DPI PNG export — 100% offline. */
(function () {
  'use strict';
  const CW = window.CraftWorks;

  const PALETTES = {
    vivid: ['#2563eb', '#f97316', '#10b981', '#eab308', '#a855f7', '#ec4899', '#06b6d4', '#ef4444'],
    office: ['#1d4ed8', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'],
    warm: ['#b45309', '#d97706', '#dc2626', '#ea580c', '#65a30d', '#9333ea', '#0284c7'],
    forest: ['#14532d', '#15803d', '#22c55e', '#0f766e', '#0d9488', '#84cc16', '#3f6212'],
    mono: ['#0f172a', '#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1'],
  };

  const CHART_TYPES = [
    { id: 'bar3d', label: '3D Block Bar', ico: '🧊' },
    { id: 'cyl3d', label: '3D Cylinder', ico: '🛢️' },
    { id: 'cone3d', label: '3D Cone Grid', ico: '🔺' },
    { id: 'area3d', label: '3D Area Ribbon', ico: '🏔️' },
    { id: 'pie3d', label: '3D Pie', ico: '🥧' },
    { id: 'pie3d_step', label: '3D Stepped Pie', ico: '🍰' },
    { id: 'donut3d', label: '3D Donut', ico: '🍩' },
    { id: 'hbar3d', label: '3D H-Bar', ico: '🧱' },
    { id: 'bar', label: '2D Bar', ico: '📊' },
    { id: 'hbar', label: '2D H-Bar', ico: '📶' },
    { id: 'line', label: 'Line', ico: '📈' },
    { id: 'area', label: '2D Area', ico: '⛰️' },
    { id: 'pie', label: '2D Pie', ico: '◔' },
    { id: 'donut', label: '2D Donut', ico: '⭕' },
    { id: 'scatter', label: 'Scatter', ico: '•' },
    { id: 'radar', label: 'Radar', ico: '🕸️' },
  ];

  function shadeHex(hex, pct) {
    const h = String(hex || '#2563eb').replace('#', '');
    if (h.length !== 6) return hex;
    const n = parseInt(h, 16);
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    const r = clamp(((n >> 16) & 255) * (1 + pct));
    const g = clamp(((n >> 8) & 255) * (1 + pct));
    const b = clamp((n & 255) * (1 + pct));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function heatColor(t) {
    // Blue (low) -> Light Blue -> Yellow -> Orange -> Red (high)
    const stops = [
      [0.0, [29, 78, 216]],
      [0.33, [96, 165, 250]],
      [0.6, [250, 204, 21]],
      [0.82, [249, 115, 22]],
      [1.0, [220, 38, 38]],
    ];
    const x = Math.max(0, Math.min(1, t));
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i], [t1, c1] = stops[i + 1];
      if (x >= t0 && x <= t1) {
        const u = (x - t0) / (t1 - t0 || 1);
        const r = Math.round(c0[0] + (c1[0] - c0[0]) * u);
        const g = Math.round(c0[1] + (c1[1] - c0[1]) * u);
        const b = Math.round(c0[2] + (c1[2] - c0[2]) * u);
        return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
      }
    }
    return '#dc2626';
  }

  /* Parses single-series OR multi-series CSV:
     "Quarter,North,South,East\nQ1,22,16,34\n..." -> { series: ['North','South','East'], rows: [{ label:'Q1', vals:[22,16,34] }] } */
  function parseTable(csv) {
    const lines = String(csv || '').trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return { series: [], rows: [] };
    const headers = lines[0].split(',').map((s) => s.trim());
    const series = headers.slice(1).map((h, i) => h || `Series ${i + 1}`);
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(',').map((s) => s.trim());
      if (parts.length < 2 || !parts[0]) continue;
      const vals = series.map((_, si) => {
        const n = Number(parts[si + 1]);
        return Number.isNaN(n) ? 0 : n;
      });
      rows.push({ label: parts[0], vals });
    }
    return { series, rows };
  }

  function buildChartSvg(doc, table) {
    const W = 780, H = 480;
    const cols = PALETTES[doc.palette] || PALETTES.vivid;
    const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const type = doc.chartType || 'bar3d';
    const { series, rows } = table;
    const S = Math.max(1, series.length);
    const depthMul = Math.max(0.4, Math.min(1.6, (Number(doc.depthScale) || 100) / 100));

    let body = `<rect width="${W}" height="${H}" fill="#ffffff" rx="10"/>`;
    body += `<text x="${W / 2}" y="30" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="18" font-weight="700" fill="#0f172a">${esc(doc.chartTitle || doc.title || 'Chart')}</text>`;

    if (!rows.length || !series.length) {
      body += `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="14" fill="#64748b">Enter CSV rows (e.g. Quarter,North,South,East) on the left</text>`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`;
    }

    const allVals = rows.flatMap((r) => r.vals);
    const maxVal = Math.max(...allVals, 1) * 1.14;
    const pickColor = (si, ri, val) => (doc.colorMode === 'heat' ? heatColor(val / maxVal) : cols[(S > 1 ? si : ri) % cols.length]);

    // 1. MULTI-SERIES 3D ISOMETRIC CHARTS (bar3d, cyl3d, cone3d, area3d)
    if (type === 'bar3d' || type === 'cyl3d' || type === 'cone3d' || type === 'area3d') {
      const padL = 74, padR = 96, padT = 60, padB = 78;
      const totalDepthX = Math.min(165, Math.max(46, S * 34 * depthMul));
      const totalDepthY = Math.min(96, Math.max(26, S * 20 * depthMul));
      const plotW = W - padL - padR - totalDepthX;
      const plotH = H - padT - padB - totalDepthY;
      const ox = padL, oy = padT + totalDepthY + plotH; // front-left floor origin

      // Project normalized (nx in 0..1, ny in 0..1, nz in 0..1 where nz=0 front, nz=1 back)
      const proj = (nx, ny, nz) => ({
        x: ox + nx * plotW + nz * totalDepthX,
        y: oy - ny * plotH - nz * totalDepthY,
      });

      // 3D Back wall, Left wall, and Floor plane
      const b0 = proj(0, 0, 1), b1 = proj(1, 0, 1), b2 = proj(1, 1, 1), b3 = proj(0, 1, 1);
      const f0 = proj(0, 0, 0), f1 = proj(1, 0, 0), l3 = proj(0, 1, 0);
      body += `<polygon points="${b0.x},${b0.y} ${b1.x},${b1.y} ${b2.x},${b2.y} ${b3.x},${b3.y}" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>`;
      body += `<polygon points="${f0.x},${f0.y} ${b0.x},${b0.y} ${b3.x},${b3.y} ${l3.x},${l3.y}" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1.2"/>`;
      body += `<polygon points="${f0.x},${f0.y} ${f1.x},${f1.y} ${b1.x},${b1.y} ${b0.x},${b0.y}" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.2"/>`;

      // Horizontal value gridlines on back & left walls
      for (let t = 0; t <= 4; t++) {
        const ny = t / 4;
        const pL = proj(0, ny, 0), pBL = proj(0, ny, 1), pBR = proj(1, ny, 1);
        const valLbl = Math.round((maxVal * ny) * 10) / 10;
        body += `<line x1="${pL.x.toFixed(1)}" y1="${pL.y.toFixed(1)}" x2="${pBL.x.toFixed(1)}" y2="${pBL.y.toFixed(1)}" stroke="#cbd5e1" stroke-width="1"/>`;
        body += `<line x1="${pBL.x.toFixed(1)}" y1="${pBL.y.toFixed(1)}" x2="${pBR.x.toFixed(1)}" y2="${pBR.y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`;
        body += `<text x="${(pL.x - 8).toFixed(1)}" y="${(pL.y + 4).toFixed(1)}" text-anchor="end" font-family="Segoe UI,sans-serif" font-size="11" fill="#475569">${valLbl}</text>`;
      }

      // Draw series back-to-front (si = S-1 down to 0) so Painter's Algorithm occludes cleanly!
      if (type === 'area3d') {
        for (let si = S - 1; si >= 0; si--) {
          const nzFront = (si + 0.15) / S;
          const nzBack = (si + 0.72) / S;
          const col = cols[si % cols.length];
          const fPts = rows.map((r, ri) => proj((ri + 0.5) / rows.length, Math.max(0, r.vals[si]) / maxVal, nzFront));
          const bPts = rows.map((r, ri) => proj((ri + 0.5) / rows.length, Math.max(0, r.vals[si]) / maxVal, nzBack));
          const fBase0 = proj(0.5 / rows.length, 0, nzFront);
          const fBaseLast = proj((rows.length - 0.5) / rows.length, 0, nzFront);
          const bBaseLast = proj((rows.length - 0.5) / rows.length, 0, nzBack);

          // Extruded top ribbon segments
          for (let ri = 0; ri < rows.length - 1; ri++) {
            body += `<polygon points="${fPts[ri].x.toFixed(1)},${fPts[ri].y.toFixed(1)} ${bPts[ri].x.toFixed(1)},${bPts[ri].y.toFixed(1)} ${bPts[ri + 1].x.toFixed(1)},${bPts[ri + 1].y.toFixed(1)} ${fPts[ri + 1].x.toFixed(1)},${fPts[ri + 1].y.toFixed(1)}" fill="${shadeHex(col, 0.24)}" stroke="${shadeHex(col, -0.15)}" stroke-width="0.9"/>`;
          }
          // Right end cap
          const lastF = fPts[fPts.length - 1], lastB = bPts[bPts.length - 1];
          body += `<polygon points="${lastF.x.toFixed(1)},${lastF.y.toFixed(1)} ${lastB.x.toFixed(1)},${lastB.y.toFixed(1)} ${bBaseLast.x.toFixed(1)},${bBaseLast.y.toFixed(1)} ${fBaseLast.x.toFixed(1)},${fBaseLast.y.toFixed(1)}" fill="${shadeHex(col, -0.28)}"/>`;
          // Front mountain wall
          const d = `M${fBase0.x.toFixed(1)},${fBase0.y.toFixed(1)} ` + fPts.map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') + ` L${fBaseLast.x.toFixed(1)},${fBaseLast.y.toFixed(1)} Z`;
          body += `<path d="${d}" fill="${col}" fill-opacity="0.9" stroke="${shadeHex(col, -0.22)}" stroke-width="1.2"/>`;
        }
      } else {
        const cellW = 0.62 / rows.length;
        const cellD = 0.58 / S;
        for (let si = S - 1; si >= 0; si--) {
          const nz0 = (si + 0.5) / S - cellD / 2;
          const nz1 = nz0 + cellD;
          for (let ri = 0; ri < rows.length; ri++) {
            const val = Math.max(0, rows[ri].vals[si]);
            const ny = val / maxVal;
            const nx0 = (ri + 0.5) / rows.length - cellW / 2;
            const nx1 = nx0 + cellW;
            const col = pickColor(si, ri, val);

            if (type === 'bar3d') {
              const p000 = proj(nx0, 0, nz0), p100 = proj(nx1, 0, nz0), p101 = proj(nx1, 0, nz1);
              const p010 = proj(nx0, ny, nz0), p110 = proj(nx1, ny, nz0), p111 = proj(nx1, ny, nz1), p011 = proj(nx0, ny, nz1);
              // Top face
              body += `<polygon points="${p010.x.toFixed(1)},${p010.y.toFixed(1)} ${p011.x.toFixed(1)},${p011.y.toFixed(1)} ${p111.x.toFixed(1)},${p111.y.toFixed(1)} ${p110.x.toFixed(1)},${p110.y.toFixed(1)}" fill="${shadeHex(col, 0.22)}" stroke="${shadeHex(col, -0.25)}" stroke-width="0.7"/>`;
              // Right face
              body += `<polygon points="${p110.x.toFixed(1)},${p110.y.toFixed(1)} ${p111.x.toFixed(1)},${p111.y.toFixed(1)} ${p101.x.toFixed(1)},${p101.y.toFixed(1)} ${p100.x.toFixed(1)},${p100.y.toFixed(1)}" fill="${shadeHex(col, -0.26)}" stroke="${shadeHex(col, -0.32)}" stroke-width="0.7"/>`;
              // Front face
              body += `<polygon points="${p000.x.toFixed(1)},${p000.y.toFixed(1)} ${p100.x.toFixed(1)},${p100.y.toFixed(1)} ${p110.x.toFixed(1)},${p110.y.toFixed(1)} ${p010.x.toFixed(1)},${p010.y.toFixed(1)}" fill="${col}" stroke="${shadeHex(col, -0.25)}" stroke-width="0.7"/>`;
              if (doc.showValues !== false && S <= 2) {
                body += `<text x="${((p010.x + p111.x) / 2).toFixed(1)}" y="${(p011.y - 4).toFixed(1)}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="10.5" font-weight="700" fill="#0f172a">${val}</text>`;
              }
            } else if (type === 'cyl3d') {
              const cxBase = proj((nx0 + nx1) / 2, 0, (nz0 + nz1) / 2);
              const cxTop = proj((nx0 + nx1) / 2, ny, (nz0 + nz1) / 2);
              const rx = Math.max(8, (plotW * cellW) * 0.46);
              const ry = Math.max(4, rx * 0.36);
              const gid = `cg_${si}_${ri}`;
              body += `<defs><linearGradient id="${gid}" x1="0" x2="1"><stop offset="0%" stop-color="${shadeHex(col, -0.22)}"/><stop offset="35%" stop-color="${shadeHex(col, 0.22)}"/><stop offset="100%" stop-color="${shadeHex(col, -0.32)}"/></linearGradient></defs>`;
              body += `<path d="M${(cxBase.x - rx).toFixed(1)},${cxBase.y.toFixed(1)} L${(cxTop.x - rx).toFixed(1)},${cxTop.y.toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0,0 ${(cxTop.x + rx).toFixed(1)},${cxTop.y.toFixed(1)} L${(cxBase.x + rx).toFixed(1)},${cxBase.y.toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0,1 ${(cxBase.x - rx).toFixed(1)},${cxBase.y.toFixed(1)} Z" fill="url(#${gid})"/>`;
              body += `<ellipse cx="${cxTop.x.toFixed(1)}" cy="${cxTop.y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${shadeHex(col, 0.25)}" stroke="${shadeHex(col, -0.15)}" stroke-width="0.7"/>`;
            } else if (type === 'cone3d') {
              const cxBase = proj((nx0 + nx1) / 2, 0, (nz0 + nz1) / 2);
              const apex = proj((nx0 + nx1) / 2, ny, (nz0 + nz1) / 2);
              const rx = Math.max(9, (plotW * cellW) * 0.5);
              const ry = Math.max(4, rx * 0.38);
              body += `<ellipse cx="${cxBase.x.toFixed(1)}" cy="${cxBase.y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${shadeHex(col, -0.28)}"/>`;
              // Left lit half + right shaded half of cone
              body += `<polygon points="${(cxBase.x - rx).toFixed(1)},${cxBase.y.toFixed(1)} ${cxBase.x.toFixed(1)},${(cxBase.y + ry).toFixed(1)} ${apex.x.toFixed(1)},${apex.y.toFixed(1)}" fill="${shadeHex(col, 0.14)}"/>`;
              body += `<polygon points="${cxBase.x.toFixed(1)},${(cxBase.y + ry).toFixed(1)} ${(cxBase.x + rx).toFixed(1)},${cxBase.y.toFixed(1)} ${apex.x.toFixed(1)},${apex.y.toFixed(1)}" fill="${shadeHex(col, -0.24)}"/>`;
            }
          }
        }
      }

      // X-axis labels (front edge)
      rows.forEach((r, ri) => {
        const p = proj((ri + 0.5) / rows.length, 0, 0);
        body += `<text x="${p.x.toFixed(1)}" y="${(p.y + 18).toFixed(1)}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="11.5" font-weight="600" fill="#1e293b">${esc(r.label.slice(0, 12))}</text>`;
      });
      // Z-axis series labels (right floor edge)
      if (S > 1) {
        series.forEach((sname, si) => {
          const p = proj(1, 0, (si + 0.5) / S);
          body += `<text x="${(p.x + 10).toFixed(1)}" y="${(p.y + 4).toFixed(1)}" font-family="Segoe UI,sans-serif" font-size="11" font-weight="700" fill="${cols[si % cols.length]}">${esc(sname.slice(0, 12))}</text>`;
        });
      }
      // Legend strip at bottom
      if (doc.showLegend !== false && S > 1 && doc.colorMode !== 'heat') {
        let lx = padL;
        series.forEach((sname, si) => {
          body += `<rect x="${lx}" y="${H - 22}" width="11" height="11" rx="2" fill="${cols[si % cols.length]}"/>`;
          body += `<text x="${lx + 15}" y="${H - 12}" font-family="Segoe UI,sans-serif" font-size="11.5" fill="#334155">${esc(sname)}</text>`;
          lx += Math.max(84, sname.length * 7.5 + 26);
        });
      }
      if (doc.yLabel) body += `<text x="18" y="${padT + totalDepthY + plotH / 2}" text-anchor="middle" transform="rotate(-90 18 ${padT + totalDepthY + plotH / 2})" font-family="Segoe UI,sans-serif" font-size="12" font-weight="700" fill="#475569">${esc(doc.yLabel)}</text>`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`;
    }

    // Single-series projection (column 0) for Pie / Donut / 2D charts
    const flatRows = rows.map((r) => ({ label: r.label, val: r.vals[0] || 0 }));
    const total = flatRows.reduce((s, r) => s + Math.max(0, r.val), 0) || 1;
    const flatMax = Math.max(...flatRows.map((r) => r.val), 1) * 1.15;

    // 2. 3D PIE, 3D STEPPED PIE & 3D DONUT
    if (type === 'pie3d' || type === 'pie3d_step' || type === 'donut3d') {
      const cx = W * 0.37, cy = H * 0.52, rx = 168, ry = 104;
      const inRx = type === 'donut3d' ? 88 : 0, inRy = type === 'donut3d' ? 54 : 0;
      const baseDepth = Math.round(30 * depthMul);
      let a0 = -Math.PI / 2;
      const slices = flatRows.map((r, i) => {
        const frac = Math.max(0, r.val) / total;
        const a1 = a0 + frac * Math.PI * 2;
        const h = type === 'pie3d_step' ? Math.round((14 + (r.val / flatMax) * 58) * depthMul) : baseDepth;
        const s = { r, i, a0, a1, h, col: cols[i % cols.length] };
        a0 = a1;
        return s;
      });
      body += `<ellipse cx="${cx}" cy="${cy + baseDepth + 14}" rx="${rx + 4}" ry="${ry * 0.92}" fill="rgba(15,23,42,0.10)"/>`;

      // Outer 3D rim walls
      slices.forEach(({ a0: s0, a1: s1, h, col }) => {
        const segs = Math.max(4, Math.ceil(((s1 - s0) / Math.PI) * 24));
        const yLift = type === 'pie3d_step' ? (h - baseDepth) : 0;
        for (let k = 0; k < segs; k++) {
          const t0 = s0 + (s1 - s0) * (k / segs), t1 = s0 + (s1 - s0) * ((k + 1) / segs);
          if (Math.sin((t0 + t1) / 2) >= -0.05) {
            const x0 = cx + rx * Math.cos(t0), y0 = cy - yLift + ry * Math.sin(t0);
            const x1 = cx + rx * Math.cos(t1), y1 = cy - yLift + ry * Math.sin(t1);
            body += `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} L${x1.toFixed(1)},${y1.toFixed(1)} L${x1.toFixed(1)},${(y1 + h).toFixed(1)} L${x0.toFixed(1)},${(y0 + h).toFixed(1)} Z" fill="${shadeHex(col, -0.28)}"/>`;
          }
        }
      });
      // Top faces
      slices.forEach(({ a0: s0, a1: s1, h, col, r }) => {
        const large = s1 - s0 > Math.PI ? 1 : 0;
        const yLift = type === 'pie3d_step' ? (h - baseDepth) : 0;
        const topCy = cy - yLift;
        const x0 = cx + rx * Math.cos(s0), y0 = topCy + ry * Math.sin(s0);
        const x1 = cx + rx * Math.cos(s1), y1 = topCy + ry * Math.sin(s1);
        if (type === 'donut3d') {
          const ix0 = cx + inRx * Math.cos(s1), iy0 = topCy + inRy * Math.sin(s1);
          const ix1 = cx + inRx * Math.cos(s0), iy1 = topCy + inRy * Math.sin(s0);
          body += `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${rx},${ry} 0 ${large},1 ${x1.toFixed(1)},${y1.toFixed(1)} L${ix0.toFixed(1)},${iy0.toFixed(1)} A${inRx},${inRy} 0 ${large},0 ${ix1.toFixed(1)},${iy1.toFixed(1)} Z" fill="${col}" stroke="#fff" stroke-width="1.5"/>`;
        } else {
          body += `<path d="M${cx},${topCy} L${x0.toFixed(1)},${y0.toFixed(1)} A${rx},${ry} 0 ${large},1 ${x1.toFixed(1)},${y1.toFixed(1)} Z" fill="${col}" stroke="#fff" stroke-width="1.5"/>`;
        }
        if (doc.showValues !== false && (s1 - s0) > 0.32) {
          const am = (s0 + s1) / 2;
          const mult = type === 'donut3d' ? 0.76 : 0.62;
          body += `<text x="${(cx + rx * mult * Math.cos(am)).toFixed(1)}" y="${(topCy + ry * mult * Math.sin(am) + 4).toFixed(1)}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="11.5" font-weight="700" fill="#ffffff">${r.val}</text>`;
        }
      });
      if (doc.showLegend !== false) {
        flatRows.forEach((r, i) => {
          const ly = 96 + i * 24;
          const pct = ((Math.max(0, r.val) / total) * 100).toFixed(1);
          body += `<rect x="${W * 0.66}" y="${ly - 11}" width="13" height="13" rx="3" fill="${cols[i % cols.length]}"/>`;
          body += `<text x="${W * 0.66 + 19}" y="${ly}" font-family="Segoe UI,sans-serif" font-size="12.5" fill="#1e293b">${esc(r.label)} (${r.val} · ${pct}%)</text>`;
        });
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`;
    }

    // 3. 2D PIE / DONUT / RADAR / HBAR / 2D CARTESIAN
    const padL = 74, padR = 36, padT = 56, padB = 64;
    const cw = W - padL - padR, ch = H - padT - padB;

    if (type === 'pie' || type === 'donut') {
      const cx = W * 0.37, cy = H * 0.54, R = 152, rIn = type === 'donut' ? 78 : 0;
      let a0 = -Math.PI / 2;
      flatRows.forEach((r, i) => {
        const a1 = a0 + (Math.max(0, r.val) / total) * Math.PI * 2;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0);
        const x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
        const col = cols[i % cols.length];
        if (type === 'donut') {
          const ix0 = cx + rIn * Math.cos(a1), iy0 = cy + rIn * Math.sin(a1);
          const ix1 = cx + rIn * Math.cos(a0), iy1 = cy + rIn * Math.sin(a0);
          body += `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${R},${R} 0 ${large},1 ${x1.toFixed(1)},${y1.toFixed(1)} L${ix0.toFixed(1)},${iy0.toFixed(1)} A${rIn},${rIn} 0 ${large},0 ${ix1.toFixed(1)},${iy1.toFixed(1)} Z" fill="${col}" stroke="#fff" stroke-width="2"/>`;
        } else {
          body += `<path d="M${cx},${cy} L${x0.toFixed(1)},${y0.toFixed(1)} A${R},${R} 0 ${large},1 ${x1.toFixed(1)},${y1.toFixed(1)} Z" fill="${col}" stroke="#fff" stroke-width="2"/>`;
        }
        a0 = a1;
      });
      if (type === 'donut') body += `<text x="${cx}" y="${cy + 6}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="18" font-weight="800" fill="#0f172a">${Math.round(total * 100) / 100}</text>`;
      if (doc.showLegend !== false) {
        flatRows.forEach((r, i) => {
          const ly = 96 + i * 24;
          const pct = ((Math.max(0, r.val) / total) * 100).toFixed(1);
          body += `<rect x="${W * 0.66}" y="${ly - 11}" width="13" height="13" rx="3" fill="${cols[i % cols.length]}"/>`;
          body += `<text x="${W * 0.66 + 19}" y="${ly}" font-family="Segoe UI,sans-serif" font-size="12.5" fill="#1e293b">${esc(r.label)} (${r.val} · ${pct}%)</text>`;
        });
      }
    } else if (type === 'radar') {
      const cx = W / 2, cy = H * 0.54, R = 158, n = flatRows.length;
      for (let ring = 1; ring <= 4; ring++) {
        const rr = (R * ring) / 4;
        const pts = flatRows.map((_, i) => {
          const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
          return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
        }).join(' ');
        body += `<polygon points="${pts}" fill="none" stroke="#e2e8f0" stroke-width="1"/>`;
      }
      flatRows.forEach((r, i) => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
        body += `<line x1="${cx}" y1="${cy}" x2="${(cx + R * Math.cos(a)).toFixed(1)}" y2="${(cy + R * Math.sin(a)).toFixed(1)}" stroke="#cbd5e1" stroke-width="1"/>`;
        body += `<text x="${(cx + (R + 20) * Math.cos(a)).toFixed(1)}" y="${(cy + (R + 20) * Math.sin(a) + 4).toFixed(1)}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="11.5" font-weight="600" fill="#334155">${esc(r.label)}</text>`;
      });
      series.forEach((_, si) => {
        const col = cols[si % cols.length];
        const pts = rows.map((r, i) => {
          const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
          const rr = (Math.max(0, r.vals[si]) / maxVal) * R;
          return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
        }).join(' ');
        body += `<polygon points="${pts}" fill="${col}" fill-opacity="0.18" stroke="${col}" stroke-width="2.2"/>`;
      });
    } else if (type === 'hbar' || type === 'hbar3d') {
      const is3d = type === 'hbar3d';
      const dx = is3d ? Math.round(11 * depthMul) : 0, dy = is3d ? Math.round(-8 * depthMul) : 0;
      const step = ch / flatRows.length;
      const bh = Math.min(34, step * 0.62);
      for (let t = 0; t <= 4; t++) {
        const x = padL + (cw * t) / 4;
        body += `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + ch}" stroke="#e2e8f0" stroke-width="1"/>`;
        body += `<text x="${x.toFixed(1)}" y="${padT + ch + 18}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="11" fill="#64748b">${Math.round((flatMax * t / 4) * 10) / 10}</text>`;
      }
      flatRows.forEach((r, i) => {
        const y = padT + step * i + (step - bh) / 2;
        const bw = Math.max(2, (Math.max(0, r.val) / flatMax) * (cw - dx));
        const col = pickColor(0, i, r.val);
        if (is3d) {
          body += `<polygon points="${padL},${y} ${padL + dx},${y + dy} ${padL + bw + dx},${y + dy} ${padL + bw},${y}" fill="${shadeHex(col, 0.2)}"/>`;
          body += `<polygon points="${padL + bw},${y} ${padL + bw + dx},${y + dy} ${padL + bw + dx},${y + bh + dy} ${padL + bw},${y + bh}" fill="${shadeHex(col, -0.25)}"/>`;
        }
        body += `<rect x="${padL}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" rx="${is3d ? 0 : 4}"/>`;
        body += `<text x="${padL - 8}" y="${(y + bh / 2 + 4).toFixed(1)}" text-anchor="end" font-family="Segoe UI,sans-serif" font-size="11.5" fill="#334155">${esc(r.label.slice(0, 12))}</text>`;
        if (doc.showValues !== false) body += `<text x="${(padL + bw + dx + 6).toFixed(1)}" y="${(y + bh / 2 + 4).toFixed(1)}" font-family="Segoe UI,sans-serif" font-size="11.5" font-weight="700" fill="#1e293b">${r.val}</text>`;
      });
    } else {
      // 2D Bar (grouped multi-series), Line, Area, Scatter
      for (let t = 0; t <= 4; t++) {
        const y = padT + ch - (ch * t) / 4;
        body += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>`;
        body += `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="Segoe UI,sans-serif" font-size="11" fill="#64748b">${Math.round((maxVal * t / 4) * 10) / 10}</text>`;
      }
      body += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + ch}" stroke="#94a3b8" stroke-width="1.5"/>`;
      body += `<line x1="${padL}" y1="${padT + ch}" x2="${W - padR}" y2="${padT + ch}" stroke="#94a3b8" stroke-width="1.5"/>`;
      const step = cw / rows.length;
      if (type === 'bar') {
        const gw = step * 0.72, bw = Math.min(44, gw / S);
        rows.forEach((r, ri) => {
          const xStart = padL + step * ri + (step - bw * S) / 2;
          r.vals.forEach((v, si) => {
            const y = padT + ch - (Math.max(0, v) / maxVal) * ch;
            const col = pickColor(si, ri, v);
            body += `<rect x="${(xStart + si * bw).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(4, bw - 2).toFixed(1)}" height="${Math.max(1, padT + ch - y).toFixed(1)}" rx="3" fill="${col}"/>`;
          });
        });
      } else {
        series.forEach((_, si) => {
          const col = cols[si % cols.length];
          const pts = rows.map((r, ri) => ({ x: padL + step * ri + step / 2, y: padT + ch - (Math.max(0, r.vals[si]) / maxVal) * ch, v: r.vals[si] }));
          if (type === 'area' && pts.length > 1) {
            body += `<path d="M${pts[0].x.toFixed(1)},${padT + ch} ${pts.map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} L${pts[pts.length - 1].x.toFixed(1)},${padT + ch} Z" fill="${col}" fill-opacity="0.2"/>`;
          }
          if ((type === 'line' || type === 'area') && pts.length > 1) {
            body += `<path d="${pts.map((p, idx) => `${idx ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" fill="none" stroke="${col}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`;
          }
          pts.forEach((p, ri) => {
            body += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="${type === 'scatter' && S === 1 ? cols[ri % cols.length] : col}" stroke="#fff" stroke-width="1.8"/>`;
          });
        });
      }
      rows.forEach((r, ri) => {
        body += `<text x="${(padL + step * ri + step / 2).toFixed(1)}" y="${padT + ch + 18}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="11.5" fill="#334155">${esc(r.label.slice(0, 14))}</text>`;
      });
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`;
  }

  function exportPng(svgStr, filename, scale) {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 780 * scale; c.height = 480 * scale;
      const ctx = c.getContext('2d');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
      }, 'image/png');
    };
    img.src = url;
  }

  function renderGraph(doc, host) {
    const { mk, markDirty, setStatus, toast, buildRibbon, downloadFile, state } = CW;
    if (!doc.chartType) doc.chartType = 'bar3d';
    if (!doc.colorMode) doc.colorMode = 'series';
    if (!doc.depthScale) doc.depthScale = 100;

    const wrap = mk('div', 'cw-gr-wrap');
    const side = mk('aside', 'cw-gr-side');
    const stage = mk('div', 'cw-gr-stage');
    const card = mk('div', 'cw-gr-card');
    stage.append(card);
    wrap.append(side, stage);
    host.append(wrap);

    const addField = (label, el) => {
      const f = mk('label', 'cw-gr-field', label);
      f.append(el);
      side.append(f);
    };

    const typeSel = mk('select');
    CHART_TYPES.forEach((ct) => {
      const o = mk('option', null, `${ct.ico} ${ct.label}`);
      o.value = ct.id;
      if (ct.id === doc.chartType) o.selected = true;
      typeSel.append(o);
    });
    typeSel.onchange = () => { doc.chartType = typeSel.value; markDirty(); draw(); rebuildRibbon(); };
    addField('Chart Format (16 Styles)', typeSel);

    const tInp = mk('input'); tInp.value = doc.chartTitle || ''; tInp.oninput = () => { doc.chartTitle = tInp.value; markDirty(); draw(); };
    addField('Chart Title', tInp);

    const palSel = mk('select');
    Object.keys(PALETTES).forEach((k) => { const o = mk('option', null, k); o.value = k; if (k === (doc.palette || 'vivid')) o.selected = true; palSel.append(o); });
    palSel.onchange = () => { doc.palette = palSel.value; markDirty(); draw(); };
    addField('Color Palette', palSel);

    const cmSel = mk('select');
    [['series', 'Color by Series'], ['heat', 'Heat Map (Blue → Red by Value)']].forEach(([v, l]) => {
      const o = mk('option', null, l); o.value = v; if (v === doc.colorMode) o.selected = true; cmSel.append(o);
    });
    cmSel.onchange = () => { doc.colorMode = cmSel.value; markDirty(); draw(); };
    addField('Color Mode', cmSel);

    const depRange = mk('input'); depRange.type = 'range'; depRange.min = '40'; depRange.max = '160'; depRange.value = String(doc.depthScale);
    depRange.oninput = () => { doc.depthScale = Number(depRange.value); markDirty(); draw(); };
    addField('3D Depth / Extrusion', depRange);

    const csvTa = mk('textarea'); csvTa.rows = 8; csvTa.value = doc.csv || '';
    csvTa.oninput = () => { doc.csv = csvTa.value; markDirty(); draw(); };
    addField('Multi-Series Data (CSV)', csvTa);

    let lastSvg = '';
    function draw() {
      const table = parseTable(doc.csv);
      lastSvg = buildChartSvg(doc, table);
      card.innerHTML = lastSvg;
      card.style.transform = `scale(${(state.zoom || 100) / 100})`;
      const ct = CHART_TYPES.find((c) => c.id === doc.chartType) || CHART_TYPES[0];
      setStatus(`Graphs · ${ct.label} · ${table.rows.length} rows × ${table.series.length} series`, 'SVG 2D/3D Studio');
    }

    function rebuildRibbon() {
      const setType = (t) => { doc.chartType = t; typeSel.value = t; markDirty(); draw(); rebuildRibbon(); };
      buildRibbon([
        {
          label: '3D Block & Area',
          items: [
            { big: true, icon: '🧊', label: '3D Bar', on: doc.chartType === 'bar3d', onClick: () => setType('bar3d') },
            { stack: [
              { icon: '🛢️', label: '3D Cylinder', on: doc.chartType === 'cyl3d', onClick: () => setType('cyl3d') },
              { icon: '🔺', label: '3D Cone', on: doc.chartType === 'cone3d', onClick: () => setType('cone3d') },
              { icon: '🏔️', label: '3D Area', on: doc.chartType === 'area3d', onClick: () => setType('area3d') },
            ] },
          ],
        },
        {
          label: '3D Pie & Ring',
          items: [
            { big: true, icon: '🥧', label: '3D Pie', on: doc.chartType === 'pie3d', onClick: () => setType('pie3d') },
            { stack: [
              { icon: '🍰', label: '3D Stepped Pie', on: doc.chartType === 'pie3d_step', onClick: () => setType('pie3d_step') },
              { icon: '🍩', label: '3D Donut', on: doc.chartType === 'donut3d', onClick: () => setType('donut3d') },
              { icon: '🧱', label: '3D H-Bar', on: doc.chartType === 'hbar3d', onClick: () => setType('hbar3d') },
            ] },
          ],
        },
        {
          label: '2D Charts',
          items: [
            { big: true, icon: '📊', label: '2D Bar', on: doc.chartType === 'bar', onClick: () => setType('bar') },
            { stack: [
              { icon: '📈', label: 'Line / Area', on: doc.chartType === 'line' || doc.chartType === 'area', onClick: () => setType(doc.chartType === 'line' ? 'area' : 'line') },
              { icon: '◔', label: 'Pie / Donut', on: doc.chartType === 'pie' || doc.chartType === 'donut', onClick: () => setType(doc.chartType === 'pie' ? 'donut' : 'pie') },
              { icon: '🕸️', label: 'Radar / •', on: doc.chartType === 'radar' || doc.chartType === 'scatter', onClick: () => setType(doc.chartType === 'radar' ? 'scatter' : 'radar') },
            ] },
          ],
        },
        {
          label: 'Export',
          items: [
            { big: true, icon: '⬇', label: 'Save SVG', onClick: () => downloadFile((doc.title || 'chart') + '.svg', lastSvg, 'image/svg+xml') },
            { stack: [
              { icon: '🖼', label: 'PNG (300 DPI)', onClick: () => { exportPng(lastSvg, (doc.title || 'chart') + '-300dpi.png', 3); toast('Exported 300 DPI PNG'); } },
              { icon: '🖼', label: 'PNG (600 DPI)', onClick: () => { exportPng(lastSvg, (doc.title || 'chart') + '-600dpi.png', 6); toast('Exported 600 DPI PNG'); } },
              { icon: '🔥', label: 'Heat Colors', on: doc.colorMode === 'heat', onClick: () => { doc.colorMode = doc.colorMode === 'heat' ? 'series' : 'heat'; cmSel.value = doc.colorMode; draw(); rebuildRibbon(); } },
            ] },
          ],
        },
      ]);
    }

    rebuildRibbon();
    draw();
    return { onZoom(z) { card.style.transform = `scale(${z / 100})`; } };
  }

  CW.registerModule('graph', renderGraph);
})();

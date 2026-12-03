/* WAVEDECK 일러스트 해안선 지도 — 홈·해변 찾기·surf-map 공용.
   WAVEMAP.svg({items, focus, active, labelTop}) → SVG 문자열.
   items: [{name, lat, lon, score, grade}]  grade: great|good|fair|poor|flat|none
   핀은 <g class="pin" data-spot="이름"> 이라 페이지에서 클릭을 위임 처리한다. */
(function (root) {
  const W = 350, H = 636;
  const X = (lon) => (lon - 125.9) * 89.74, Y = (lat) => (38.75 - lat) * 110.68;
  const COAST = [[128.36,38.62],[128.48,38.42],[128.55,38.30],[128.60,38.18],[128.66,38.08],[128.72,38.02],[128.87,37.85],[128.97,37.74],[129.05,37.65],[129.10,37.55],[129.24,37.35],[129.33,37.10],[129.40,36.85],[129.43,36.65],[129.40,36.40],[129.42,36.10],[129.57,36.02],[129.50,35.88],[129.45,35.70],[129.38,35.50],[129.28,35.32],[129.20,35.16],[129.05,35.07],[128.85,35.05],[128.70,34.92],[128.50,34.85],[128.30,34.82],[128.05,34.90],[127.85,34.78],[127.65,34.68],[127.45,34.55],[127.25,34.50],[127.05,34.58],[126.85,34.42],[126.60,34.30],[126.45,34.40],[126.35,34.60],[126.30,34.80],[126.42,35.00],[126.38,35.20],[126.48,35.45],[126.58,35.65],[126.72,35.95],[126.62,36.12],[126.52,36.35],[126.38,36.55],[126.18,36.65],[126.12,36.82],[126.28,36.98],[126.55,37.00],[126.70,37.10],[126.62,37.30],[126.45,37.38],[126.33,37.47],[126.50,37.58],[126.58,37.72],[126.75,37.92],[127.05,38.18],[127.40,38.32],[127.80,38.30],[128.10,38.32],[128.36,38.62]];
  function smooth(pts) {                       // 닫힌 Catmull-Rom → 베지어 (손그림 같은 부드러운 해안선)
    const P = pts.slice(0, -1).map(([lo, la]) => [X(lo), Y(la)]), n = P.length, f = (v) => v.toFixed(1);
    let d = `M${f(P[0][0])},${f(P[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)},${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)},${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])},${f(p2[1])}`;
    }
    return d + "Z";
  }
  const LAND = smooth(COAST);
  const JEJU = smooth([[126.17,33.30],[126.235,33.395],[126.30,33.45],[126.45,33.51],[126.65,33.545],[126.80,33.575],[126.95,33.50],[126.96,33.41],[126.84,33.318],[126.70,33.255],[126.60,33.225],[126.40,33.215],[126.27,33.215],[126.17,33.30]]);
  const COLORS = {
    great: { fill: "var(--accent,#c23b22)", ring: "var(--accent,#c23b22)" },
    good: { fill: "var(--ink,#141210)", ring: "var(--ink,#141210)" },
    fair: { fill: "var(--paper,#f3efe6)", ring: "var(--ink,#141210)" },
    poor: { fill: "#b9b1a2", ring: "#b9b1a2" }, flat: { fill: "#b9b1a2", ring: "#b9b1a2" },
    none: { fill: "none", ring: "#b9b1a2" },
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function svg(opt) {
    const items = (opt.items || []).filter((p) => p.lat != null);
    const zoomed = !!opt.focus && items.length > 0 && items.length < 40;
    let vx = 0, vy = 0, vw = W, vh = H, labelX = 0, colTop = 0, colBottom = 0;
    if (zoomed) {
      const xs = items.map((p) => X(p.lon)), ys = items.map((p) => Y(p.lat));
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const span = Math.max(maxX - minX, maxY - minY, 40);
      const pad = span * 0.35;
      vx = minX - pad; vy = minY - pad;
      const labelSpace = span * 0.9;
      vw = (maxX - minX) + pad * 2 + labelSpace; vh = (maxY - minY) + pad * 2;
      const ratio = 1.15;                       // 세로:가로
      if (vh / vw < ratio) { const need = vw * ratio; vy -= (need - vh) / 2; vh = need; }
      else { const need = vh / ratio; vw = need; }
      labelX = maxX + span * 0.35; colTop = vy + vh * 0.08; colBottom = vy + vh * 0.92;
    }
    const k = vw / W;                            // 화면 px 1개당 단위
    const fs = 11.5 * k * (zoomed ? 1.25 : 1), rBig = (zoomed ? 6 : 5) * k, r = (zoomed ? 5 : 4) * k, sw = 1.4 * k;

    const waves = [120, 300, 520].map((y) => `<path d="M-50,${y} C40,${y - 8} 120,${y + 8} 200,${y} S330,${y - 8} 420,${y}" />`).join("");
    const sorted = [...items].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));

    const pins = items.map((p) => {
      const c = COLORS[p.grade] || COLORS.none, on = opt.active === p.name;
      const rr = on ? rBig * 1.5 : (p.grade === "great" ? rBig : r);
      return `<g class="pin" data-spot="${esc(p.name)}" tabindex="0" role="button" aria-label="${esc(p.name)} ${p.score == null ? "자료 없음" : p.score.toFixed(1) + "점"}">
<circle cx="${X(p.lon).toFixed(1)}" cy="${Y(p.lat).toFixed(1)}" r="${(12 * k).toFixed(2)}" fill="transparent"/>
<circle cx="${X(p.lon).toFixed(1)}" cy="${Y(p.lat).toFixed(1)}" r="${rr.toFixed(2)}" fill="${c.fill}" stroke="${on ? "var(--accent,#c23b22)" : c.ring}" stroke-width="${(on ? 2.4 : 1.4) * k}"/></g>`;
    }).join("");

    let labels = "";
    if (zoomed) {
      const order = [...items].sort((a, b) => Y(a.lat) - Y(b.lat));
      const step = (colBottom - colTop) / Math.max(1, order.length - 1);
      labels = order.map((p, i) => {
        const ly = order.length === 1 ? (colTop + colBottom) / 2 : colTop + step * i, on = opt.active === p.name;
        const sc = p.score == null ? "–" : p.score.toFixed(1);
        return `<g class="pin" data-spot="${esc(p.name)}"><line x1="${X(p.lon).toFixed(1)}" y1="${Y(p.lat).toFixed(1)}" x2="${(labelX - 3 * k).toFixed(1)}" y2="${ly.toFixed(1)}" stroke="#b9b1a2" stroke-width="${(0.8 * k).toFixed(2)}"/>
<text x="${labelX.toFixed(1)}" y="${ly.toFixed(1)}" dominant-baseline="middle" font-size="${fs.toFixed(2)}" font-weight="${on ? 700 : 500}" fill="var(--ink,#141210)">${esc(p.name)} <tspan font-family="'Noto Serif KR',serif" font-weight="900" fill="${p.grade === "great" ? "var(--accent,#c23b22)" : "var(--ink,#141210)"}">${sc}</tspan></text></g>`;
      }).join("");
    } else {
      const placed = [];
      const pick = [];
      for (const p of sorted) {
        if (pick.length >= (opt.labelTop ?? 6) || p.score == null) break;
        const y = Y(p.lat), left = X(p.lon) > 200;
        if (placed.some((q) => q.left === left && Math.abs(q.y - y) < 22 * k)) continue;
        placed.push({ y, left }); pick.push(p);
      }
      labels = pick.map((p) => {
        const x = X(p.lon), y = Y(p.lat), left = x > 200;
        const tx = left ? x - 10 * k : x + 10 * k, ty = y;
        return `<g class="pin" data-spot="${esc(p.name)}"><text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${left ? "end" : "start"}" dominant-baseline="middle" font-size="${fs.toFixed(2)}" font-weight="600" fill="var(--ink,#141210)" paint-order="stroke" stroke="var(--paper,#f3efe6)" stroke-width="${(3 * k).toFixed(2)}">${esc(p.name)} <tspan font-family="'Noto Serif KR',serif" font-weight="900" fill="${p.grade === "great" ? "var(--accent,#c23b22)" : "var(--ink,#141210)"}">${p.score == null ? "–" : p.score.toFixed(1)}</tspan></text></g>`;
      }).join("");
    }

    const seaLbl = zoomed ? "" : `<g font-family="'Noto Serif KR',serif" font-size="13" font-style="italic" fill="#8f877a"><text x="300" y="100" text-anchor="end">동해</text><text x="200" y="525">남해</text><text x="4" y="300">서해</text><text x="110" y="600">제주</text></g>`;
    return `<svg class="wmap" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" role="img" aria-label="해안선 지도${opt.focus ? " — " + esc(opt.focus) : ""}">
${zoomed ? "" : `<g fill="none" stroke="#d9d2c4" stroke-width="${k.toFixed(2)}">${waves}</g>`}
<path d="${LAND}" fill="var(--land,#e7e1d4)" stroke="var(--ink,#141210)" stroke-width="${sw.toFixed(2)}" stroke-linejoin="round"/>
<path d="${JEJU}" fill="var(--land,#e7e1d4)" stroke="var(--ink,#141210)" stroke-width="${sw.toFixed(2)}"/>
${seaLbl}${pins}${labels}</svg>`;
  }

  root.WAVEMAP = { svg, X, Y };
})(typeof globalThis !== "undefined" ? globalThis : window);

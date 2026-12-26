/* SWELLPRESS 점수 엔진 — 앱(index.html)과 카드 API(api/*)가 함께 쓰는 단일 소스.
   브라우저: <script src="/score.js"> (classic) → window.WAVESCORE
   서버:     import '../score.js' → globalThis.WAVESCORE
   점수 로직을 바꿀 때는 이 파일만 고치면 앱과 카드가 같이 바뀝니다. */
(function (root) {
  const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

  function windRel(from, facing) {
    if (from == null) return { label: "–", q: .5, cls: "side" };
    const d = angDiff(from, (facing + 180) % 360);
    if (d <= 45) return { label: "오프쇼어", q: 1, cls: "off" };
    if (d <= 100) return { label: "사이드", q: .5, cls: "side" };
    return { label: "온쇼어", q: 0, cls: "on" };
  }
  /* 스웰이 해변 정면으로 들어오는 정도. 90도를 넘으면 육지에 가려 도달하지 않는다 */
  function swellWindow(from, facing) {
    if (from == null) return { q: .5, label: "–", cls: "mid" };
    const d = angDiff(from, facing);
    let q;
    if (d <= 35) q = 1;
    else if (d <= 70) q = 1 - (d - 35) / 35 * 0.5;
    else if (d <= 90) q = 0.5 - (d - 70) / 20 * 0.35;
    else q = Math.max(0, 0.15 - (d - 90) / 40 * 0.15);
    const label = d <= 35 ? "정면" : d <= 70 ? "비스듬" : d <= 90 ? "측면" : "가림";
    return { q, label, cls: q >= .75 ? "good" : q >= .4 ? "mid" : "bad", deg: d };
  }
  /* 스웰 대 풍랑 비율 = 파도가 정돈된 정도 */
  function cleanliness(sw, ww) {
    if (sw == null && ww == null) return { q: .5, label: "–", cls: "mid" };
    const s = sw || 0, w = ww || 0;
    if (s + w < 0.05) return { q: .3, label: "–", cls: "mid" };
    const r = s / (s + w);
    return { q: r, label: r >= .7 ? "클린" : r >= .45 ? "보통" : "초피", cls: r >= .7 ? "good" : r >= .45 ? "mid" : "bad", ratio: r };
  }
  // 큰 파도 감점: 국내 해변 대부분은 모래 바닥 비치 브레이크라 2m를 넘으면 해변 전체가 한꺼번에 부서지기 쉽다(클로즈아웃).
  // 2.0m까지 그대로, 3.5m 이상 ×0.45. 큰 파도를 버티는 곳은 지형 프로필 maxH(m)로 시작점을 올린다.
  function bigDamp(h, maxH) {
    const a = maxH || 2.0, b = a + 1.5;
    return h <= a ? 1 : h >= b ? 0.45 : 1 - 0.55 * (h - a) / (b - a);
  }
  function evaluate(h, p, wind, windQ, swQ, clQ, maxH) {
    if (h == null) return null;
    let sh;
    if (h < 0.3) sh = 0; else if (h < 1.2) sh = (h - 0.3) / 0.9;
    else if (h <= 1.8) sh = 1; else if (h <= 3.0) sh = Math.max(.3, 1 - (h - 1.8) / 1.2 * .6); else sh = .25;
    const per = p || 0, sp = per < 4 ? 0 : Math.min(1, (per - 4) / 6);
    const ws = wind == null ? 5 : wind, sw = Math.max(0, 1 - ws / 12) * (0.45 + 0.55 * windQ);
    const parts = { 파고: sh, 주기: sp, 바람: sw, 스웰각: swQ, 정돈도: clQ };
    // 파도가 작으면 바람·각도·정돈도가 좋아도 탈 파도가 없다 → 총점을 깎는다 (0.2m 이하 ×0.45, 0.5m 이상 그대로)
    const g = h >= 0.5 ? 1 : h <= 0.2 ? 0.45 : 0.45 + 0.55 * (h - 0.2) / 0.3;
    const G = bigDamp(h, maxH);
    const total = (sh * .30 + sp * .20 + sw * .22 + swQ * .16 + clQ * .12) * g * G;
    return { total: Math.round(total * 100) / 10, parts };
  }
  const verdict = s => s == null ? "자료 없음" : s >= 7.5 ? "아주 좋음" : s >= 6 ? "좋음" : s >= 4.5 ? "탈 만함" : s >= 3 ? "아쉬움" : "플랫에 가까움";
  const verdictKey = s => s == null ? "none" : s >= 7.5 ? "great" : s >= 6 ? "good" : s >= 4.5 ? "fair" : s >= 3 ? "poor" : "flat";

  /* 지형 프로필 반영 판정 */
  function swellWindowP(from, facing, pf) {
    if (from == null) return { q: .5, label: "–", cls: "mid", byProfile: false };
    if (pf && pf.swellFrom != null && pf.swellTo != null) {
      const a = pf.swellFrom, b = pf.swellTo, span = ((b - a + 360) % 360) || 360, off = (from - a + 360) % 360;
      if (off <= span) {
        const edge = Math.min(off, span - off);
        return { q: edge >= 15 ? 1 : 0.7 + edge / 15 * 0.3, label: "잘 받는 각", cls: "good", byProfile: true };
      }
      const gap = Math.min((from - b + 360) % 360, (a - from + 360) % 360);
      return { q: gap <= 25 ? 0.5 : gap <= 60 ? 0.25 : 0.05, label: gap <= 25 ? "가장자리" : "안 받는 각", cls: gap <= 25 ? "mid" : "bad", byProfile: true };
    }
    return Object.assign(swellWindow(from, facing), { byProfile: false });
  }
  function windRelP(from, facing, pf) {
    const base = windRel(from, facing);
    if (from == null || !pf || pf.blockFrom == null || pf.blockTo == null) return base;
    const span = ((pf.blockTo - pf.blockFrom + 360) % 360) || 360, off = (from - pf.blockFrom + 360) % 360;
    if (off <= span && base.q < 0.75) return { label: base.label + " (차폐)", q: 0.75, cls: "side", byProfile: true };
    return base;
  }

  /* 한 시간 단위 점수 — 앱 merge()와 카드가 동일하게 사용
     o: {h,p,ws,wd,swD,waveDir,swH,wwH,tide,tmin,tmax,facing,pf} */
  function scoreHour(o) {
    const pf = o.pf || null;
    let rel = windRelP(o.wd, o.facing, pf);
    // 1m/s 미만은 방향이 의미 없으니 표시는 '무풍'으로(점수 q는 원래 값 유지)
    if (o.ws != null && o.ws < 1) rel = { ...rel, label: "무풍", cls: "calm" };
    const win = swellWindowP(o.swD ?? o.waveDir, o.facing, pf);
    const cl = cleanliness(o.swH, o.wwH);
    const ev = evaluate(o.h, o.p, o.ws, rel.q, win.q, cl.q, pf && +pf.maxH > 0 ? +pf.maxH : null);
    let tideFit = null;
    if (pf && pf.tide && o.tide != null && o.tmin != null && o.tmax > o.tmin) {
      const pos = (o.tide - o.tmin) / (o.tmax - o.tmin);
      tideFit = pf.tide === "high" ? pos : pf.tide === "low" ? 1 - pos : 1 - Math.abs(pos - 0.5) * 2;
      if (ev) ev.total = Math.round(ev.total * (0.94 + 0.12 * tideFit) * 10) / 10;
    }
    return { rel, win, cl, tideFit, s: ev ? ev.total : null, parts: ev ? ev.parts : null };
  }

  /* 하루 중 가장 좋은 시간 (05~19시) — 앱 '가장 좋은 시간대'와 동일 */
  function bestOfDay(rows) {
    return rows.filter(h => h.s != null && h.hour >= 5 && h.hour <= 19).reduce((a, b) => !a || b.s > a.s ? b : a, null);
  }

  /* Supabase spot_profiles 행 → 프로필 객체 */
  function profileFromRow(r) {
    return { bottom: r.bottom || "", level: r.level || "", tide: r.tide_pref || "",
      swellFrom: r.swell_from, swellTo: r.swell_to, blockFrom: r.block_from, blockTo: r.block_to, note: r.note || "" };
  }


  /* 부이 관측으로 예보 파고 보정 — 가까운 부이(15km 이내)의 관측 파고 ÷ 같은 시각 예보 파고 비율을
     관측 시각부터 12시간에 걸쳐 1로 줄여 가며 곱한다. 비율은 0.6~1.8로 제한. times는 "YYYY-MM-DDTHH:MM"(KST). */
  function buoyFit(spot, buoys, times, heights, maxKm) {
    if (!spot || !buoys || !buoys.length || !times || !times.length) return null;
    const R = Math.PI / 180, km = (a1, o1, a2, o2) => { const x = Math.sin((a2 - a1) * R / 2) ** 2 + Math.cos(a1 * R) * Math.cos(a2 * R) * Math.sin((o2 - o1) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
    // 해변별로 반경(buoyKm)을 넓히거나, 자기 부이(buoyCode)만 쓰게 할 수 있다(spots.js)
    const lim = spot.buoyKm || maxKm || 15;
    const ms = (t) => Date.parse(t + ":00Z");
    const near = [];
    for (const b of buoys) {
      if (spot.buoyCode && b.code !== spot.buoyCode) continue;
      const d = km(spot.lat, spot.lon, b.lat, b.lon);
      if (d > lim || !(b.wave > 0)) continue;
      const dg = String(b.time || "").replace(/\D/g, "");
      if (dg.length < 10) continue;
      const obsT = `${dg.slice(0, 4)}-${dg.slice(4, 6)}-${dg.slice(6, 8)}T${dg.slice(8, 10)}:00`, t0 = ms(obsT);
      let k = times.indexOf(obsT);
      if (k < 0) { let best = 1e15; times.forEach((t, i) => { const x = Math.abs(ms(t) - t0); if (x < best) { best = x; k = i; } }); if (best > 3 * 3600e3) continue; }
      const model = heights[k];
      if (!(model > 0.2)) continue;
      near.push({ b, d, obsT, t0, model, r: b.wave / model });
    }
    if (!near.length) return null;
    // 두 부이 사이 해변은 거리 반비례로 섞는다
    near.sort((a, c) => a.d - c.d);
    const use = near.slice(0, 2), wsum = use.reduce((a, x) => a + 1 / Math.max(1, x.d), 0);
    const raw = use.reduce((a, x) => a + x.r / Math.max(1, x.d), 0) / wsum;
    const ratio = Math.min(1.8, Math.max(0.6, raw));
    if (Math.abs(ratio - 1) < 0.08) return null;
    const t0 = Math.min(...use.map((x) => x.t0)), obsT = use[0].obsT;
    const f = (t) => { const dt = (ms(t) - t0) / 3600e3; if (dt < -24) return 1; if (dt <= 0) return ratio; return dt >= 12 ? 1 : 1 + (ratio - 1) * (1 - dt / 12); };
    return { code: use.map((x) => x.b.code).join("+"), name: use.map((x) => x.b.name).join("·"), obs: use[0].b.wave, model: use[0].model, ratio: Math.round(ratio * 100) / 100, km: Math.round(use[0].d), obsT, f };
  }
  root.WAVESCORE = { buoyFit, angDiff, windRel, swellWindow, cleanliness, evaluate, verdict, verdictKey,
    swellWindowP, windRelP, scoreHour, bestOfDay, profileFromRow };
})(typeof globalThis !== "undefined" ? globalThis : window);

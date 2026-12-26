/* SWELLPRESS 전국 랭킹 — 전체 해변 예보를 2번의 일괄 요청으로 받아 score.js로 계산.
   홈(커버 스토리·TOP 10)과 지도(surf-map.html)가 함께 쓴다. 30분 캐시. */
(function (root) {
  const MARINE = "https://marine-api.open-meteo.com/v1/marine";
  const FORECAST = "https://api.open-meteo.com/v1/forecast";
  const MV = "wave_height,wave_direction,wave_period,wind_wave_height,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature,sea_level_height_msl";
  const TTL = 30 * 60 * 1000, KEY = "surf.national.v8";
  const DIR8 = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
  const dir8 = (d) => (d == null ? "" : DIR8[Math.round((((d % 360) + 360) % 360) / 45) % 8]);

  const kst = (offsetDays) => new Date(Date.now() + 9 * 3600e3 + (offsetDays || 0) * 86400e3);
  const ymd = (d) => d.toISOString().slice(0, 10);

  function readCache() {
    try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && Date.now() - v.at < TTL ? v : null; } catch (e) { return null; }
  }
  function writeCache(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

  async function loadProfiles(sb) {
    if (!sb || !sb.url || !sb.key) return {};
    try {
      const h = { apikey: sb.key };
      if (/^eyJ/.test(sb.key)) h.Authorization = "Bearer " + sb.key;
      const r = await fetch(sb.url.replace(/\/$/, "") + "/rest/v1/spot_profiles?limit=500", { headers: h });
      if (!r.ok) return {};
      const map = {};
      (await r.json() || []).forEach((row) => (map[row.spot] = root.WAVESCORE.profileFromRow(row)));
      return map;
    } catch (e) { return {}; }
  }

  /* 원자료(fetch) → 해변별 시간 행. 캐시에는 원자료만 저장해 점수 로직이 바뀌어도 즉시 반영 */
  async function fetchBuoys() {
    if (typeof location === "undefined") return [];
    try { const j = await fetch("/api/buoys").then((r) => r.json()); return Array.isArray(j.list) ? j.list : []; } catch (e) { return []; }
  }
  async function fetchRaw(spots, sb, buoys) {
    const lat = spots.map((s) => s.lat).join(","), lon = spots.map((s) => s.lon).join(",");
    const q = `latitude=${lat}&longitude=${lon}&timezone=Asia%2FSeoul&forecast_days=4`;
    let buoysOut = [];
    const [m, w, profiles] = await Promise.all([
      fetch(`${MARINE}?${q}&hourly=${MV}`).then((r) => r.json()),
      fetch(`${FORECAST}?${q}&hourly=wind_speed_10m,wind_direction_10m,temperature_2m&wind_speed_unit=ms`).then((r) => r.json()),
      loadProfiles(sb),
      buoys ? Promise.resolve(buoys) : fetchBuoys(),
    ]).then(([m, w, p, b]) => (buoysOut = b, [m, w, p]));
    if (m.error || w.error) throw new Error((m.reason || w.reason) || "예보 요청 오류");
    return { at: Date.now(), m: Array.isArray(m) ? m : [m], w: Array.isArray(w) ? w : [w], profiles, buoys: buoysOut };
  }

  function compute(spots, raw) {
    const S = root.WAVESCORE;
    return spots.map((sp, i) => {
      const mh = raw.m[i]?.hourly || {}, wh = raw.w[i]?.hourly || {};
      const pf = raw.profiles[sp.name] || null;
      const wi = {}; (wh.time || []).forEach((t, k) => (wi[t] = k));
      const tideAll = (mh.sea_level_height_msl || []).filter((v) => v != null);
      const tmin = tideAll.length ? Math.min(...tideAll) : null, tmax = tideAll.length ? Math.max(...tideAll) : null;
      const fit = S.buoyFit ? S.buoyFit(sp, raw.buoys, mh.time || [], mh.wave_height || []) : null;
      const rows = (mh.time || []).map((t, k) => {
        const j = wi[t];
        const fk = fit ? fit.f(t) : 1, H = (v) => (v == null ? v : v * fk);
        const ws = j == null ? null : wh.wind_speed_10m?.[j], wd = j == null ? null : wh.wind_direction_10m?.[j];
        const sc = S.scoreHour({ h: H(mh.wave_height?.[k]), p: mh.wave_period?.[k], ws, wd,
          swD: mh.swell_wave_direction?.[k], waveDir: mh.wave_direction?.[k], swH: H(mh.swell_wave_height?.[k]),
          wwH: H(mh.wind_wave_height?.[k]), tide: mh.sea_level_height_msl?.[k], tmin, tmax, facing: sp.facing, pf });
        return { t, date: t.slice(0, 10), hour: +t.slice(11, 13), wave: H(mh.wave_height?.[k]), waveRaw: mh.wave_height?.[k], adj: fk !== 1 ? Math.round(fk * 100) / 100 : null, period: mh.wave_period?.[k],
          swellH: H(mh.swell_wave_height?.[k]), swellP: mh.swell_wave_period?.[k], sst: mh.sea_surface_temperature?.[k],
          wind: ws, windDir: wd, air: j == null ? null : wh.temperature_2m?.[j],
          inp: { swD: mh.swell_wave_direction?.[k], waveDir: mh.wave_direction?.[k], swH: mh.swell_wave_height?.[k], wwH: mh.wind_wave_height?.[k], tide: mh.sea_level_height_msl?.[k], tmin, tmax, facing: sp.facing, pf }, ...sc };
      });
      return { spot: sp, rows, hasProfile: !!pf, buoy: fit ? { code: fit.code, name: fit.name, obs: fit.obs, model: fit.model, ratio: fit.ratio, km: fit.km, obsT: fit.obsT } : null };
    });
  }

  /* 발행 규칙 (브랜드 가이드) — 매일 17:00 발행, 다음 날 판. 창간호 = 2026-12-04판 */
  const LAUNCH = Date.UTC(2026, 11, 4), PUB_HOUR = 17;
  const DOW = "일월화수목금토";
  function issueNo(dateYmd) { const [y, m, d] = dateYmd.split("-").map(Number); return Math.round((Date.UTC(y, m - 1, d) - LAUNCH) / 86400e3) + 1; }
  function issueLabel(dateYmd) { const n = issueNo(dateYmd); return n >= 1 ? `제${n}호` : "창간 준비호"; }
  /* 지금 나와 있는 최신 호의 날짜: 17시 이후면 내일판, 아니면 오늘판 */
  function currentEdition() { const t = kst(0); return t.getUTCHours() >= PUB_HOUR ? ymd(kst(1)) : ymd(t); }
  function dow(dateYmd) { const [y, m, d] = dateYmd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
  /* 이번 주말(토·일) 중 예보 범위(오늘~3일 뒤) 안에 있는 날짜 */
  function weekendDates() { const out = []; for (let i = 0; i < 4; i++) { const d = ymd(kst(i)); const w = dow(d); if (w === 6 || w === 0) out.push(d); if (w === 0) break; } return out; }
  /* 호외: 1위가 1.8m 이상의 큰 파도이면서 아주 좋음(7.5+) */
  const isExtra = (r) => !!(r && r.best && r.best.wave != null && r.best.wave >= 1.8 && r.score >= 7.5);

  /* day: "today" | "tomorrow" | "weekend". 오늘은 지금 이후(05~19시)만, 내일은 앱 '가장 좋은 시간대'와 동일 */
  function rank(computed, day) {
    const S = root.WAVESCORE;
    const today = ymd(kst(0));
    const dates = day === "weekend" ? weekendDates() : [day === "tomorrow" ? ymd(kst(1)) : today];
    const nowH = kst(0).getUTCHours();
    const list = computed.map(({ spot, rows, hasProfile }) => {
      let best = null;
      for (const date of dates) {
        let cand = rows.filter((r) => r.date === date);
        if (date === today) cand = cand.filter((r) => r.hour >= nowH);
        const b = S.bestOfDay(cand);
        if (b && (!best || b.s > best.s)) best = b;
      }
      return { spot, best, hasProfile, score: best ? best.s : null, verdict: S.verdict(best ? best.s : null), grade: S.verdictKey(best ? best.s : null) };
    });
    list.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    return { date: dates[0], dates, list, remaining: list.some((r) => r.best) };
  }

  /* 사람이 읽는 한 줄 코멘트 — 수치에서 자동 생성 (지어내는 내용 없음) */
  function comment(r) {
    const b = r.best; if (!b) return "";
    const WIN = { "정면": "정면으로", "비스듬": "비스듬히", "측면": "측면으로", "가림": "가린 각도로", "잘 받는 각": "잘 받는 각으로", "가장자리": "가장자리로", "안 받는 각": "안 받는 각으로" };
    const size = [b.wave == null ? "" : `${b.wave.toFixed(1)}m`, b.period == null ? "" : `${Math.round(b.period)}초`].filter(Boolean).join(" ");
    const clean = b.cl && b.cl.label !== "–" ? `${b.cl.label} ` : "";
    const win = WIN[b.win && b.win.label] ? ` ${WIN[b.win.label]}` : "";
    let wind = "";
    if (b.wind != null) {
      const w = `${dir8(b.windDir)}풍 ${Math.round(b.wind)}m/s`;
      wind = b.wind < 1.5 ? " 바람은 거의 없다." : b.rel.cls === "off" ? ` ${w} 오프쇼어가 면을 눌러 준다.` : b.rel.cls === "on" ? ` ${w} 온쇼어가 면을 흩트린다.` : ` ${w} 바람이 옆에서 분다.`;
    }
    const tail = r.score >= 7.5 ? " 가장 정돈된 파도." : r.score >= 6 ? " 충분히 탈 만한 컨디션." : r.score >= 4.5 ? " 연습용으로 무난한 정도." : " 기대는 낮추는 편이 좋다.";
    return `${b.hour}시, ${size} ${clean}파도가${win} 들어온다.${wind}${tail}`.replace(/\s+/g, " ");
  }

  async function load(opts) {
    const spots = root.WAVESPOTS;
    let raw = opts && opts.force ? null : readCache();
    if (!raw) { raw = await fetchRaw(spots, opts && opts.supabase, opts && opts.buoys); if (!(opts && opts.buoys)) writeCache(raw); }
    return { at: raw.at, computed: compute(spots, raw) };
  }

  root.WAVENATIONAL = { load, rank, comment, dir8, kst, ymd, issueNo, issueLabel, currentEdition, weekendDates, isExtra, dow, DOW, PUB_HOUR };
})(typeof globalThis !== "undefined" ? globalThis : window);

// GET /api/watertemp → 국립해양조사원 조위관측소 최신 관측데이터(공공데이터포털 1192136/dtRecent)에서
// 관측소별 최신 수온·기온·풍속을 받아, 해변마다 가장 가까운 관측소 값을 붙인다.
// 환경변수 KHOA_SERVICE_KEY(없으면 KMA_SERVICE_KEY — 같은 공공데이터포털 계정 키)가 필요하다.
// ?debug=1 이면 응답 필드 이름과 관측소별 상태를 함께 돌려준다(키는 노출하지 않음).
import '../spots.js';

const SPOTS = globalThis.WAVESPOTS;
const EP = 'https://apis.data.go.kr/1192136/dtRecent/GetDTRecentApiService';
// 조위관측소 코드 후보. 응답에 좌표가 오므로 실제 위치는 응답으로 판단한다.
const CODES = Array.from({ length: 70 }, (_, i) => 'DT_' + String(i + 1).padStart(4, '0'));
const MAX_KM = 70;
// 해변 근처 관측소만 부른다(?scan=1 로 전체 후보를 훑어 목록을 갱신).
let STATIONS = CODES;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const json = (body, status = 200, cache = 'public, s-maxage=1800, stale-while-revalidate=3600') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });

const num = (v) => { if (v == null || v === '' || v === '-') return null; const n = parseFloat(v); return isFinite(n) && n > -50 && n < 60 ? n : null; };
const coord = (v) => { const n = parseFloat(v); return isFinite(n) && n !== 0 ? n : null; };
// 수온 0은 결측(장비 미설치·점검)으로 본다. 한국 연안 바닷물이 0℃일 일은 없다.
const wtemp = (v) => { const n = num(v); return n == null || n <= 0.5 ? null : n; };
const pick = (o, res) => { for (const re of res) { const k = Object.keys(o).find((k) => re.test(k)); if (k != null && o[k] != null && o[k] !== '') return o[k]; } return null; };
const F = {
  name: [/obs.*(nm|name)/i, /obsvtr.*nm/i, /^nm$/i, /name/i],
  lat: [/^lat$/i, /lat/i],
  lon: [/^(lon|lot|lng)$/i, /lon|lot|lng/i],
  time: [/obs.*(dt|time|tm)/i, /record.*time/i, /^(dt|tm|time)$/i, /(dt|time|tm)$/i],
  water: [/^wtem$/i, /^wt$/i, /water.?temp/i, /wtem|wtr.?tmp|wt.?tem/i],
  air: [/^artmp$/i, /air.?temp/i, /artmp|ar.?tem|air.?tmp/i],
  wind: [/^wspd$/i, /wind.?speed/i, /wspd|wnd.?spd|wind.?sp/i],
};
function km(a, b, c, d) { const R = 6371, r = Math.PI / 180; const x = (c - a) * r, y = (d - b) * r;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }

async function one(code, k) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(`${EP}?serviceKey=${k}&type=json&obsCode=${code}&numOfRows=20&pageNo=1`, { signal: ctl.signal });
    const text = await r.text(); let j;
    try { j = JSON.parse(text); } catch { return { code, err: 'nonjson:' + text.slice(0, 80) }; }
    const cm = j?.OpenAPI_ServiceResponse?.cmmMsgHeader;
    if (cm) return { code, err: `${cm.returnReasonCode} ${cm.errMsg}`, rate: cm.returnReasonCode === '23' };
    const head = j?.header || j?.response?.header;
    if (head && head.resultCode && head.resultCode !== '00') return { code, err: `${head.resultCode} ${head.resultMsg || ''}`.trim() };
    const body = j?.body || j?.response?.body || {};
    let items = body?.items?.item ?? body?.items ?? body?.item ?? [];
    if (!Array.isArray(items)) items = [items];
    items = items.filter(Boolean);
    if (!items.length) return { code, err: 'empty', raw: text.slice(0, 400) };
    const rows = items.map((o) => ({ o, time: String(pick(o, F.time) ?? ''), water: wtemp(pick(o, F.water)) }))
      .sort((a, b) => b.time.localeCompare(a.time));
    const latest = rows.find((x) => x.water != null) || rows[0];
    const o = latest.o;
    return { code, name: pick(o, F.name), lat: coord(pick(o, F.lat)), lon: coord(pick(o, F.lon)), time: latest.time,
      water: latest.water, air: num(pick(o, F.air)), wind: num(pick(o, F.wind)), keys: Object.keys(o) };
  } catch (e) { return { code, err: e.name === 'AbortError' ? 'timeout' : e.message }; }
  finally { clearTimeout(t); }
}

export async function GET(req) {
  const debug = new URL(req.url).searchParams.get('debug') === '1';
  const key = process.env.KHOA_SERVICE_KEY || process.env.KMA_SERVICE_KEY;
  if (!key) return json({ ok: false, reason: 'no_key', bySpot: {} }, 200, 'no-store');
  const k = key.includes('%') ? key : encodeURIComponent(key);
  // 초당 호출 제한이 있어 2개씩 순차로, 제한에 걸리면 잠깐 쉬고 한 번 더 시도한다.
  const sc = new URL(req.url).searchParams.get('scan');
  const codes = sc ? sc.split(',').flatMap((r) => { const [a, b] = r.split('-').map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, i) => 'DT_' + String(a + i).padStart(4, '0')); }) : STATIONS;
  const res = [];
  for (let i = 0; i < codes.length; i += 2) {
    const part = await Promise.all(codes.slice(i, i + 2).map((c) => one(c, k)));
    for (let r of part) { if (r.rate) { await sleep(400); r = await one(r.code, k); } res.push(r); }
    await sleep(120);
  }
  const st = res.filter((r) => !r.err && r.water != null && r.lat != null && r.lon != null);
  const bySpot = {};
  SPOTS.forEach((s) => {
    let best = null, bd = 1e9;
    st.forEach((x) => { const d = km(s.lat, s.lon, x.lat, x.lon); if (d < bd) { bd = d; best = x; } });
    if (best && bd <= MAX_KM) bySpot[s.name] = { water: best.water, air: best.air, wind: best.wind, station: best.name, code: best.code, time: best.time, km: Math.round(bd) };
  });
  const out = { ok: st.length > 0, source: '국립해양조사원 조위관측소 최신 관측', stations: st.length, bySpot };
  if (!st.length) out.reason = (res.find((r) => r.err && !/empty/.test(r.err)) || res[0] || {}).err || 'no_data';
  if (debug) {
    out.sampleKeys = (res.find((r) => r.keys) || {}).keys || null;
    out.detail = res.map(({ keys, raw, ...r }, i) => (i < 2 ? { ...r, raw } : r));
  }
  return json(out, 200, out.ok && !debug ? undefined : 'no-store');
}

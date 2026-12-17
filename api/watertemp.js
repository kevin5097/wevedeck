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

const json = (body, status = 200, cache = 'public, s-maxage=1800, stale-while-revalidate=3600') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });

const num = (v) => { if (v == null || v === '' || v === '-') return null; const n = parseFloat(v); return isFinite(n) && n > -50 && n < 60 ? n : null; };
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
    const head = j?.header || j?.response?.header;
    if (head && head.resultCode && head.resultCode !== '00') return { code, err: `${head.resultCode} ${head.resultMsg || ''}`.trim() };
    const body = j?.body || j?.response?.body || {};
    let items = body?.items?.item ?? body?.items ?? body?.item ?? [];
    if (!Array.isArray(items)) items = [items];
    items = items.filter(Boolean);
    if (!items.length) return { code, err: 'empty', raw: text.slice(0, 400) };
    const rows = items.map((o) => ({ o, time: String(pick(o, F.time) ?? ''), water: num(pick(o, F.water)) }))
      .sort((a, b) => b.time.localeCompare(a.time));
    const latest = rows.find((x) => x.water != null) || rows[0];
    const o = latest.o;
    return { code, name: pick(o, F.name), lat: num(pick(o, F.lat)), lon: num(pick(o, F.lon)), time: latest.time,
      water: latest.water, air: num(pick(o, F.air)), wind: num(pick(o, F.wind)), keys: Object.keys(o) };
  } catch (e) { return { code, err: e.name === 'AbortError' ? 'timeout' : e.message }; }
  finally { clearTimeout(t); }
}

export async function GET(req) {
  const debug = new URL(req.url).searchParams.get('debug') === '1';
  const key = process.env.KHOA_SERVICE_KEY || process.env.KMA_SERVICE_KEY;
  if (!key) return json({ ok: false, reason: 'no_key', bySpot: {} }, 200, 'no-store');
  const k = key.includes('%') ? key : encodeURIComponent(key);
  const res = await Promise.all(CODES.map((c) => one(c, k)));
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

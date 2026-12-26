// 해양관측부이(국립해양조사원 twRecent) 최신 관측 — 자동 관측, 예보 보정, /api/buoys가 함께 쓴다.
// 서비스 미신청(403)이면 빈 목록. 같은 함수 인스턴스 안에서는 15분 동안 다시 부르지 않는다.
const BUOYS = (process.env.KHOA_BUOYS || 'TW_0062,TW_0069,TW_0075,TW_0080,TW_0081,TW_0089,TW_0090,TW_0091,TW_0092,TW_0093,TW_0094,TW_0095').split(',').filter(Boolean);
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
let memo = null;

async function one(code, k) {
  const r = await fetch(`https://apis.data.go.kr/1192136/twRecent/GetTWRecentApiService?serviceKey=${k}&type=json&obsCode=${code}&numOfRows=1`, { signal: AbortSignal.timeout(6000) });
  if (r.status === 403) throw Object.assign(new Error('not_registered'), { code: 403 });
  const j = await r.json();
  const it = j?.body?.items?.item?.[0] || j?.response?.body?.items?.item?.[0] || j?.body?.items?.item || null;
  const o = Array.isArray(it) ? it[0] : it;
  if (!o) return null;
  const pick = (...ks) => { for (const x of ks) if (o[x] != null && o[x] !== '') return o[x]; return null; };
  const wave = num(pick('wvhgt', 'wave_height', 'wh', 'sigWvhgt'));
  const lat = num(pick('lat', 'obsvtrLat')), lon = num(pick('lot', 'lon', 'obsvtrLot'));
  if (wave == null || wave <= 0 || lat == null || lon == null) return null;
  return { code, name: pick('obsvtrNm', 'obs_post_name') || code, wave, period: num(pick('wvpd')), wind: num(pick('wspd')), windDir: num(pick('wndrct')), lat, lon, time: String(pick('obsrvnDt', 'record_time') || '') };
}

export async function getBuoys({ fresh = false } = {}) {
  if (!fresh && memo && Date.now() - memo.at < 15 * 60e3) return memo.v;
  const key = process.env.KHOA_SERVICE_KEY || process.env.KMA_SERVICE_KEY;
  if (!key || !BUOYS.length) return { list: [], note: BUOYS.length ? 'no_key' : 'no_buoy_codes' };
  const k = key.includes('%') ? key : encodeURIComponent(key);
  let note = '';
  const res = await Promise.all(BUOYS.map((c) => one(c, k).catch((e) => { note = e.code === 403 ? 'not_registered' : e.message; return null; })));
  const v = { list: res.filter(Boolean), note };
  memo = { at: Date.now(), v };
  return v;
}

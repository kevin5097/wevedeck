// /api/autocheckin — 사람이 체크인하지 않아도 해변별 '자동 관측' 한 줄을 남긴다.
// 매일 07시·12시(KST) Vercel Cron이 부른다. 수동 실행은 헤더 x-admin-pw, 미리보기는 ?dry=1.
// 파고: 국립해양조사원 해양관측부이 관측값(가까운 부이 25km 이내) → 없으면 예보 모델 현재 시각 값.
// 바람·수온: 조위관측소 관측값(/api/watertemp) → 없으면 예보 모델.
// surf_checkins에 source='auto'로 넣고, 화면에서는 사람 체크인 수·순위에 섞지 않는다.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import '../score.js';
import '../spots.js';
import '../national.js';

const S = globalThis.WAVESCORE, N = globalThis.WAVENATIONAL, SPOTS = globalThis.WAVESPOTS;
const SB_URL = 'https://lgrgsvoxdzzbbrxbnalx.supabase.co';
const SB_PUB = 'sb_publishable_2-T72SgnioMi0y3UJ2gaEQ_urpoAq-Q';
const ADMIN_HASH = '8c37fb890291d02f01fc192aa8463008293a808ff7b1c33a9e6c711830cc1a63';
const BUOY_KM = 15;

const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const km = (a1, o1, a2, o2) => { const r = Math.PI / 180, x = Math.sin((a2 - a1) * r / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin((o2 - o1) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

// 관리자 로그인 쿠키(/api/shops가 발급, Path=/api) — 같은 서명 방식
function sessionOk(req) {
  if (!process.env.SUPABASE_SERVICE_KEY) return false;
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)sp_admin=(\d{1,12})\.([\w-]{43})(?:;|$)/);
  if (!m || +m[1] <= Date.now() / 1000) return false;
  const sig = createHmac('sha256', `${process.env.SUPABASE_SERVICE_KEY}:${ADMIN_HASH}`).update(`sp_admin:${m[1]}`).digest('base64url');
  return timingSafeEqual(Buffer.from(m[2]), Buffer.from(sig));
}
function allowed(req) {
  if (sessionOk(req)) return true;
  const ua = req.headers.get('user-agent') || '';
  const auth = req.headers.get('authorization') || '';
  if (process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`) return true;
  if (!process.env.CRON_SECRET && /vercel-cron/i.test(ua)) return true;
  const pw = req.headers.get('x-admin-pw') || '';
  return !!pw && createHash('sha256').update(pw).digest('hex') === ADMIN_HASH;
}

async function sb(path, init = {}) {
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_KEY 없음');
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init,
    headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json', ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}

// 해양관측부이(파고). 서비스 미신청(403)이면 빈 배열.
// 파고를 재는 해양관측부이(2026-12-23 확인). 해수욕장 부이 + 연안 섬 부이.
const BUOYS = (process.env.KHOA_BUOYS || 'TW_0062,TW_0069,TW_0075,TW_0080,TW_0081,TW_0089,TW_0090,TW_0091,TW_0092,TW_0093,TW_0094,TW_0095').split(',').filter(Boolean);
async function buoys() {
  const key = process.env.KHOA_SERVICE_KEY || process.env.KMA_SERVICE_KEY;
  if (!key || !BUOYS.length) return { list: [], note: BUOYS.length ? 'no_key' : 'no_buoy_codes' };
  const k = key.includes('%') ? key : encodeURIComponent(key);
  const list = []; let note = '';
  for (const code of BUOYS) {
    try {
      const r = await fetch(`https://apis.data.go.kr/1192136/twRecent/GetTWRecentApiService?serviceKey=${k}&type=json&obsCode=${code}&numOfRows=1`, { signal: AbortSignal.timeout(6000) });
      if (r.status === 403) { note = 'not_registered'; break; }
      const j = await r.json();
      const it = j?.body?.items?.item?.[0] || j?.response?.body?.items?.item?.[0] || j?.body?.items?.item || null;
      const o = Array.isArray(it) ? it[0] : it;
      if (!o) continue;
      const pick = (...ks) => { for (const x of ks) if (o[x] != null && o[x] !== '') return o[x]; return null; };
      const wave = num(pick('wvhgt', 'wave_height', 'wh', 'sigWvhgt'));
      const lat = num(pick('lat', 'obsvtrLat')), lon = num(pick('lot', 'lon', 'obsvtrLot'));
      if (wave != null && wave > 0 && lat != null && lon != null) list.push({ code, name: pick('obsvtrNm', 'obs_post_name') || code, wave, period: num(pick('wvpd')), wind: num(pick('wspd')), windDir: num(pick('wndrct')), lat, lon, time: String(pick('obsrvnDt', 'record_time') || '') });
    } catch (e) { note = e.message; }
    await new Promise((r) => setTimeout(r, 150));
  }
  return { list, note };
}

const SIZES = [[0.2, '장판'], [0.3, '발목'], [0.5, '무릎'], [0.7, '허벅지'], [0.9, '허리'], [1.2, '가슴'], [1.5, '어깨'], [2.0, '머리'], [99, '오버헤드']];
const sizeOf = (h) => SIZES.find(([m]) => h < m)[1];
function condOf(ws, relCls, h) {
  if (h != null && h >= 2.8) return '정크'; // 큰 너울은 바람과 상관없이 해변 전체가 한꺼번에 부서진다(12/26 경포·동호·남애 웹캠 대조)
  if (ws == null) return null;
  if (ws < 2.5) return '클린'; // 2~3m/s 미만 약한 바람은 방향과 상관없이 면이 거의 흐트러지지 않는다(12/23 제주 웹캠 대조)
  if (relCls === 'off') return ws < 8 ? '클린' : '초피';
  if (relCls === 'on') return ws < 5 ? '초피' : '정크';
  return ws < 4 ? '클린' : ws < 7 ? '초피' : '정크';
}
const rideOf = (s, h) => (h < 0.3 || h >= 3 ? 'bad' : s >= 6 ? 'good' : s >= 4 ? 'ok' : 'bad');

export async function GET(req) {
  const url = new URL(req.url);
  const dry = url.searchParams.has('dry');
  if (!dry && !allowed(req)) return json({ ok: false, reason: 'auth' }, 401);
  const t0 = N.kst(0), today = N.ymd(t0), hour = t0.getUTCHours();

  const [nat, wt, by] = await Promise.all([
    N.load({ force: true, supabase: { url: SB_URL, key: SB_PUB } }),
    fetch(`${url.origin}/api/watertemp`).then((r) => r.json()).catch(() => ({ bySpot: {} })),
    buoys(),
  ]);

  const recent = new Set();
  const expires = new Date(Date.now() + 5 * 3600e3).toISOString(); // 다음 실행 전까지 보이게
  const out = [];
  for (const { spot, rows } of nat.computed) {
    if (recent.has(spot.name)) continue;
    const r = rows.find((x) => x.date === today && x.hour === hour);
    if (!r || r.wave == null) continue;
    let bu = null, bd = 1e9;
    by.list.forEach((b) => { const d = km(spot.lat, spot.lon, b.lat, b.lon); if (d < bd) { bd = d; bu = b; } });
    const ob = bu && bd <= BUOY_KM ? bu : null;
    const st = wt.bySpot?.[spot.name];
    const ws = ob?.wind ?? st?.wind ?? r.wind;
    const wd = ob?.windDir ?? r.windDir;
    const h = ob ? ob.wave : r.wave;
    const p = ob?.period ?? r.period;
    // 관측값이 있으면 점수를 관측 파고·주기·바람으로 다시 계산 (스웰 방향·조위는 예보)
    const sc = ob && r.inp ? S.scoreHour({ h, p, ws, wd, ...r.inp }) : r;
    const relCls = ws != null && ws < 2.5 ? 'calm' : S.windRel(wd, spot.facing).cls;
    const short = (n) => String(n).replace(/해수욕장$/, '');
    const parts = [ob ? `${short(ob.name)} 부이 파고 ${h.toFixed(1)}m` : `예보 파고 ${h.toFixed(1)}m`];
    if (p != null) parts.push(`${Math.round(p)}초`);
    if (ws != null) parts.push(ob?.wind != null ? `바람 ${ws.toFixed(1)}m/s` : st?.wind != null ? `${st.station} 관측 바람 ${ws.toFixed(1)}m/s` : `예보 바람 ${ws.toFixed(1)}m/s`);
    if (ob) parts.push(`부이까지 ${Math.round(bd)}km`);
    const obsWave = ob ? h : null;
    out.push({ spot: spot.name, size_label: sizeOf(h), cond_label: condOf(ws, relCls, h),
      crowd: null, rideable: rideOf(sc.s, h), note: (obsWave != null ? '자동 관측 · ' : '자동 추정 · ') + parts.join(' · '),
      verified: false, dist_m: null, source: 'auto', model_wave: r.wave, model_period: r.period, model_score: r.s, client_id: 'swellpress-auto', expires_at: expires });
  }

  if (dry) return json({ ok: true, dry: true, hour, buoy: { count: by.list.length, note: by.note, list: by.list.map((b) => `${b.code} ${b.name} ${b.wave}m`) }, n: out.length, rows: out });
  try {
    // 실행할 때마다 이전 자동 줄을 지우고 새로 넣는다(아직 보이는 것만 지워 해변당 1개 유지)
    if (out.length) {
      await sb(`surf_checkins?source=eq.auto&expires_at=gt.${encodeURIComponent(new Date().toISOString())}`, { method: 'DELETE' }); // 지난 기록은 남긴다
      await sb('surf_checkins', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(out) });
    }
    return json({ ok: true, inserted: out.length, skipped: 0, buoy: { count: by.list.length, note: by.note } });
  } catch (e) { return json({ ok: false, error: e.message }, 500); }
}

// /api/shops — 해변별 '겨울 영업 확인 샵' 관리용 서버 API.
// 공개 화면은 Supabase에서 status='confirmed'만 직접 읽는다(RLS). 이 API는 관리자 전용이다.
//   GET  /api/shops            헤더 x-admin-pw  → 후보·확인 전체 목록
//   POST /api/shops            헤더 x-admin-pw, body {spot,name,...} → 해변당 1곳 upsert
//   DELETE /api/shops?spot=..  헤더 x-admin-pw → 삭제
//   DELETE /api/shops?session              → 로그아웃(쿠키 삭제)
// 비밀번호가 맞으면 서명된 로그인 쿠키(180일, HttpOnly)를 준다. 이후에는 쿠키만으로 통과하고, 쓸 때마다 기한이 늘어난다.
// 비밀번호 해시나 SUPABASE_SERVICE_KEY를 바꾸면 발급한 쿠키는 모두 무효가 된다.
// 환경변수 SUPABASE_SERVICE_KEY(service_role 키)가 필요하다. 비밀번호는 index.html·admin.html과 같은 해시로 확인한다.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const SB_URL = 'https://lgrgsvoxdzzbbrxbnalx.supabase.co';
const ADMIN_HASH = '8c37fb890291d02f01fc192aa8463008293a808ff7b1c33a9e6c711830cc1a63';
const FIELDS = ['spot', 'name', 'instagram', 'phone', 'winter_open', 'status', 'source', 'source_url', 'checked_at', 'note'];

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

const COOKIE = 'sp_admin', TTL = 180 * 86400;
const cookie = (v, age) => `${COOKIE}=${v}; Path=/api; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
const sign = (exp) => createHmac('sha256', `${process.env.SUPABASE_SERVICE_KEY}:${ADMIN_HASH}`).update(`sp_admin:${exp}`).digest('base64url');
function sessionOk(req) {
  if (!process.env.SUPABASE_SERVICE_KEY) return false;
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)sp_admin=(\d{1,12})\.([\w-]{43})(?:;|$)/);
  return !!m && +m[1] > Date.now() / 1000 && timingSafeEqual(Buffer.from(m[2]), Buffer.from(sign(m[1])));
}
function authed(req) {
  const pw = req.headers.get('x-admin-pw') || '';
  if (pw) return createHash('sha256').update(pw).digest('hex') === ADMIN_HASH;
  return sessionOk(req);
}
// 인증된 응답에 로그인 쿠키를 새로 붙인다
function keep(res) {
  if (process.env.SUPABASE_SERVICE_KEY) { const exp = Math.floor(Date.now() / 1000) + TTL; res.headers.append('Set-Cookie', cookie(`${exp}.${sign(exp)}`, TTL)); }
  return res;
}
async function sb(path, init = {}) {
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!key) throw Object.assign(new Error('SUPABASE_SERVICE_KEY 환경변수가 없습니다'), { code: 'no_key' });
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init,
    headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json', ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const fail = (e) => json({ ok: false, reason: e.code || 'error', error: e.message }, e.code === 'no_key' ? 503 : 500);

const keyKind = (k) => !k ? 'none' : k.startsWith('sb_secret_') ? 'secret' : k.startsWith('sb_publishable_') ? 'publishable' : k.startsWith('eyJ') ? (JSON.parse(Buffer.from(k.split('.')[1] || '', 'base64url').toString() || '{}').role || 'jwt') : 'unknown';

export async function GET(req) {
  // 진단용: 키 '종류'만 알려준다(키 값은 노출하지 않음)
  if (new URL(req.url).searchParams.has('diag')) {
    let kind; try { kind = keyKind(process.env.SUPABASE_SERVICE_KEY); } catch { kind = 'unparsable'; }
    let rows = null, err = null; try { rows = (await sb('spot_shops?select=spot')).length; } catch (e) { err = e.message.slice(0, 160); }
    return json({ ok: true, key: kind, env: process.env.VERCEL_ENV || null, rows, err });
  }
  if (!authed(req)) return json({ ok: false, reason: 'auth' }, 401);
  try { return keep(json({ ok: true, rows: await sb('spot_shops?select=*&order=spot') })); } catch (e) { return fail(e); }
}

export async function POST(req) {
  if (!authed(req)) return json({ ok: false, reason: 'auth' }, 401);
  let b; try { b = await req.json(); } catch { return json({ ok: false, reason: 'bad_json' }, 400); }
  const row = {};
  FIELDS.forEach((k) => { if (b[k] !== undefined) row[k] = typeof b[k] === 'string' ? b[k].trim() || null : b[k]; });
  if (!row.spot || !row.name) return json({ ok: false, reason: 'spot과 name은 필수입니다' }, 400);
  if (row.status && !['candidate', 'confirmed'].includes(row.status)) return json({ ok: false, reason: 'status 값 오류' }, 400);
  if (row.instagram) row.instagram = row.instagram.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '');
  row.updated_at = new Date().toISOString();
  try {
    const out = await sb('spot_shops?on_conflict=spot', { method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(row) });
    return keep(json({ ok: true, row: out?.[0] || null }));
  } catch (e) { return fail(e); }
}

export async function DELETE(req) {
  if (new URL(req.url).searchParams.has('session')) { const r = json({ ok: true }); r.headers.append('Set-Cookie', cookie('', 0)); return r; }
  if (!authed(req)) return json({ ok: false, reason: 'auth' }, 401);
  const spot = new URL(req.url).searchParams.get('spot');
  if (!spot) return json({ ok: false, reason: 'spot 필요' }, 400);
  try { await sb(`spot_shops?spot=eq.${encodeURIComponent(spot)}`, { method: 'DELETE' }); return json({ ok: true }); } catch (e) { return fail(e); }
}

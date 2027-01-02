// 관리자 로그인 쿠키(sp_admin) 확인 — /api/shops가 발급한다. 새 API는 이 파일을 같이 쓴다.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
export const SB_URL = 'https://lgrgsvoxdzzbbrxbnalx.supabase.co';
export const ADMIN_HASH = '8c37fb890291d02f01fc192aa8463008293a808ff7b1c33a9e6c711830cc1a63';
const sign = (exp) => createHmac('sha256', `${process.env.SUPABASE_SERVICE_KEY}:${ADMIN_HASH}`).update(`sp_admin:${exp}`).digest('base64url');
export function adminOk(req) {
  const pw = req.headers.get('x-admin-pw') || '';
  if (pw) return createHash('sha256').update(pw).digest('hex') === ADMIN_HASH;
  if (!process.env.SUPABASE_SERVICE_KEY) return false;
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)sp_admin=(\d{1,12})\.([\w-]{43})(?:;|$)/);
  return !!m && +m[1] > Date.now() / 1000 && timingSafeEqual(Buffer.from(m[2]), Buffer.from(sign(m[1])));
}
export async function sb(path, init = {}) {
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!key) throw Object.assign(new Error('no_key'), { code: 'no_key' });
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init, signal: init.signal || AbortSignal.timeout(5000),
    headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json', ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw Object.assign(new Error(`${r.status} ${t.slice(0, 160)}`), { code: r.status === 404 || /relation|does not exist/.test(t) ? 'no_table' : 'db' });
  return t ? JSON.parse(t) : null;
}
export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

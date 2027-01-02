// 라이딩 분석 입장 쿠키(sp_ride): <만료초>.<코드>.<서명>. 서명 키는 서버 키에서 만든다(키가 바뀌면 전부 무효).
import { createHmac, timingSafeEqual } from 'node:crypto';
export const RIDE_COOKIE = 'sp_ride', RIDE_TTL = 120 * 86400; // 베타~공개 직후까지 넉넉히
const sig = (exp, code) => createHmac('sha256', `${process.env.SUPABASE_SERVICE_KEY}:sp_ride`).update(`${exp}.${code}`).digest('base64url');
export const normCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
export function rideCookie(code) {
  const exp = Math.floor(Date.now() / 1000) + RIDE_TTL;
  return `${RIDE_COOKIE}=${exp}.${code}.${sig(exp, code)}; Path=/; Max-Age=${RIDE_TTL}; HttpOnly; Secure; SameSite=Lax`;
}
export const clearRide = () => `${RIDE_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
export function readRide(req) {
  if (!process.env.SUPABASE_SERVICE_KEY) return null;
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)sp_ride=(\d{1,12})\.([A-Z0-9]{3,16})\.([\w-]{43})(?:;|$)/);
  if (!m || +m[1] < Date.now() / 1000) return null;
  return timingSafeEqual(Buffer.from(m[3]), Buffer.from(sig(m[1], m[2]))) ? m[2] : null;
}

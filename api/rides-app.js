// /rides/app?lang=ko|en — 초대 코드로 입장한 사람(또는 관리자)에게만 분석 화면을 준다.
// 분석 화면 원본은 api/_private/rides-*.html이고, tools/build_rides.mjs가 api/_rides_pages.js로 묶는다(정적 파일로는 공개되지 않는다).
import { adminOk, sb } from './_admin.js';
import { readRide } from './_ride.js';
import PAGES from './_rides_pages.js';

export async function GET(req) {
  const u = new URL(req.url);
  const lang = u.searchParams.get('lang') === 'en' ? 'en' : 'ko';
  const code = readRide(req);
  let ok = adminOk(req);
  if (!ok && code) {
    try { const [row] = await sb(`ride_invites?code=eq.${code}&select=active`, { signal: AbortSignal.timeout(2500) }); ok = !!row?.active; }
    catch { ok = true; } // DB가 잠시 안 되면 이미 받은 입장권은 살려 둔다
  }
  if (!ok) return new Response(null, { status: 302, headers: { Location: `/rides?lang=${lang}`, 'Cache-Control': 'no-store' } });
  return new Response(PAGES[lang], { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } });
}

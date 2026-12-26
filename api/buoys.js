// /api/buoys — 해양관측부이 최신 관측(공개, 20분 캐시). 홈·상세가 예보 파고 보정에 쓴다.
import { getBuoys } from './_buoys.js';
export async function GET() {
  const { list, note } = await getBuoys();
  return new Response(JSON.stringify({ at: new Date().toISOString(), list, note: note || undefined }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, s-maxage=1200, stale-while-revalidate=600' } });
}

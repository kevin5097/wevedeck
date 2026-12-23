// 임시 점검용: 국립해양조사원 OpenAPI 경로를 키 없이 넘기면 서버 키를 붙여 원문 앞부분만 돌려준다.
export async function GET(req) {
  const p = new URL(req.url).searchParams.get('p') || '';
  if (!/^\/1192136\/[A-Za-z]+\/[A-Za-z]+\?/.test(p)) return new Response('bad path', { status: 400 });
  const key = process.env.KHOA_SERVICE_KEY || process.env.KMA_SERVICE_KEY;
  const k = key.includes('%') ? key : encodeURIComponent(key);
  try {
    const r = await fetch(`https://apis.data.go.kr${p}&serviceKey=${k}`, { signal: AbortSignal.timeout(8000) });
    const t = await r.text();
    return new Response(`${r.status}\n` + t.slice(0, 2500), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  } catch (e) { return new Response('ERR ' + e.message, { status: 200 }); }
}

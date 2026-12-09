// GET /api/warnings → 기상청 특보현황(공공데이터포털 WthrWrnInfoService/getPwnStatus)에서 풍랑특보만 골라 해변별로 매칭
// 환경변수 KMA_SERVICE_KEY(공공데이터포털 인증키, Decoding 키 권장)가 필요하다.
import '../spots.js';
import '../warn.js';

const W = globalThis.WAVEWARN;
const SPOTS = globalThis.WAVESPOTS;
const EP = 'https://apis.data.go.kr/1360000/WthrWrnInfoService/getPwnStatus';

const json = (body, status = 200, cache = 'public, s-maxage=600, stale-while-revalidate=1800') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });

export async function GET() {
  const key = process.env.KMA_SERVICE_KEY;
  if (!key) return json({ ok: false, reason: 'no_key', warnings: [], bySpot: {} }, 200, 'no-store');
  const k = key.includes('%') ? key : encodeURIComponent(key);
  try {
    const r = await fetch(`${EP}?serviceKey=${k}&pageNo=1&numOfRows=10&dataType=JSON`);
    const text = await r.text();
    let j;
    try { j = JSON.parse(text); } catch { throw new Error('기상청 응답 형식 오류: ' + text.slice(0, 120)); }
    const head = j?.response?.header;
    if (head && head.resultCode !== '00') throw new Error(`기상청 ${head.resultCode} ${head.resultMsg}`);
    let items = j?.response?.body?.items?.item || [];
    if (!Array.isArray(items)) items = [items];
    items.sort((a, b) => String(b.tmFc).localeCompare(String(a.tmFc)));
    const cur = items[0];
    if (!cur) return json({ ok: true, tmFc: null, warnings: [], bySpot: {}, pre: [], preBySpot: {} });
    const parsed = W.parse(cur.t6);
    const pre = W.parsePre(cur.t7);
    const bySpot = {}, preBySpot = {};
    SPOTS.forEach((s) => {
      const h = W.forSpot(s, parsed); if (h) bySpot[s.name] = h;
      const p = W.forSpotPre(s, pre); if (p) preBySpot[s.name] = p;
    });
    return json({ ok: true, tmFc: String(cur.tmFc), tmEf: String(cur.tmEf || ''), warnings: parsed, bySpot, pre, preBySpot, t7: String(cur.t7 || ''), source: '기상청 특보현황' });
  } catch (e) {
    return json({ ok: false, reason: e.message, warnings: [], bySpot: {} }, 200, 'no-store');
  }
}

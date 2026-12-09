// GET /api/caption?date=YYYY-MM-DD → { date, caption, image_url, rows }
// Zapier/텔레그램용. image_url에는 캐시 우회용 v 파라미터 포함.
import { getForecast, kstDate, buildCaption } from './_forecast.js';

// Node.js 런타임 (Web 표준 Request/Response 시그니처)

export async function GET(req) {
  const url = new URL(req.url);
  const q = url.searchParams.get('date') || '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : kstDate(1);
  try {
    // 캡션은 내일판이라 현재 특보는 넣지 않는다(내일 특보는 알 수 없음).
    const rows = await getForecast(date);
    const body = {
      date,
      caption: buildCaption(date, rows),
      image_url: `${url.origin}/api/card?date=${date}&v=${Date.now()}`,
      rows: rows.map(({ name, region, hour, wave, period, windText, sst, score, verdict, offshore, hasProfile }) => ({ name, region, hour, wave, period, wind: windText, sst, score, verdict, offshore, hasProfile })),
    };
    return new Response(JSON.stringify(body), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
}

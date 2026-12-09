// GET /api/caption?date=YYYY-MM-DD → { date, caption, image_url, rows }
// Zapier/텔레그램용. image_url에는 캐시 우회용 v 파라미터 포함.
import { getForecast, kstDate, buildCaption } from './_forecast.js';

// Node.js 런타임 (Web 표준 Request/Response 시그니처)

export async function GET(req) {
  const url = new URL(req.url);
  const q = url.searchParams.get('date') || '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : kstDate(1);
  try {
    const [rows, warn] = await Promise.all([
      getForecast(date),
      fetch(`${url.origin}/api/warnings`).then((r) => r.json()).catch(() => null),
    ]);
    const body = {
      date,
      caption: buildCaption(date, rows, warn && warn.ok ? warn : null),
      warnings: warn && warn.ok ? warn.bySpot : null,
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

// GET /api/caption?date=YYYY-MM-DD → { date, caption, image_url, rows }
// Zapier/텔레그램용. image_url에는 캐시 우회용 v 파라미터 포함.
import { getEdition, threadsText, holidayCaption, kstDate, buildCaption } from './_forecast.js';

// Node.js 런타임 (Web 표준 Request/Response 시그니처)

export async function GET(req) {
  const url = new URL(req.url);
  const q = url.searchParams.get('date') || '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : kstDate(1);
  try {
    // 캡션은 내일판이라 현재 특보는 넣지 않는다(내일 특보는 알 수 없음).
    const hq = url.searchParams.get('holiday'), force = hq === '1' ? true : hq === '0' ? false : undefined;
    const { rows, hol } = await getEdition(date, { force });
    const body = {
      date,
      holiday: hol.holiday,
      national_top: hol.top,
      caption: hol.holiday ? holidayCaption(date, hol) : buildCaption(date, rows),
      // 카드도 캡션과 같은 판정을 쓰도록 휴간 여부를 고정해서 넘긴다
      image_url: `${url.origin}/api/card?date=${date}&holiday=${hol.holiday ? 1 : 0}&v=${Date.now()}`,
      threads_text: threadsText(date, rows, hol),
      story_url: `${url.origin}/api/card?date=${date}&holiday=${hol.holiday ? 1 : 0}&fmt=story&v=${Date.now()}`,
      // 스토리에 붙일 링크 스티커 주소와 짧은 안내 (텔레그램 메시지용)
      story_text: `스토리용 · ${hol.holiday ? '휴간' : '내일 파도'}\n링크 스티커: swellpress.vercel.app/?ref=ig_story`,
      rows: rows.map(({ name, region, hour, wave, period, windText, sst, score, verdict, offshore, hasProfile }) => ({ name, region, hour, wave, period, wind: windText, sst, score, verdict, offshore, hasProfile })),
    };
    return new Response(JSON.stringify(body), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
}

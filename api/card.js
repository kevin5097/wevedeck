// GET /api/card?date=YYYY-MM-DD  → 1080x1350 PNG (기본: 내일, KST)
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { getForecast, kstDate } from './_forecast.js';
import { cardTree } from './_render.js';

// Node.js 런타임 (Web 표준 Request/Response 시그니처)

const FONT = (subset, w) =>
  `https://cdn.jsdelivr.net/fontsource/fonts/noto-sans-kr@latest/${subset}-${w}-normal.woff`;

async function loadFonts() {
  // korean 서브셋에 한글 11,000자+라틴 문자가 모두 들어 있어 이것만 로드
  return Promise.all(
    [400, 700, 900].map(async (w) => ({
      name: 'NotoSansKR', weight: w, style: 'normal',
      data: await fetch(FONT('korean', w)).then((r) => r.arrayBuffer()),
    }))
  );
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.get('date') || '') ? searchParams.get('date') : kstDate(1);
  try {
    const [rows, fonts] = await Promise.all([getForecast(date), loadFonts()]);
    const svg = await satori(cardTree(date, rows), { width: 1080, height: 1350, fonts });
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1080 } }).render().asPng();
    return new Response(png, {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=600' },
    });
  } catch (e) {
    return new Response(`card error: ${e.message}`, { status: 502 });
  }
}

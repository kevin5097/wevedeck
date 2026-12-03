// GET /api/card?date=YYYY-MM-DD  → 1080x1350 PNG (기본: 내일, KST)
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { getForecast, kstDate } from './_forecast.js';
import { cardTree } from './_render.js';

// Node.js 런타임 (Web 표준 Request/Response 시그니처)

const FONT = (family, w) =>
  `https://cdn.jsdelivr.net/fontsource/fonts/${family}@latest/korean-${w}-normal.woff`;

async function loadFonts() {
  // korean 서브셋에 한글+라틴이 모두 들어 있다. 본문 Noto Sans KR, 제목·숫자 Noto Serif KR
  const specs = [['noto-sans-kr', 'NotoSansKR', 400], ['noto-sans-kr', 'NotoSansKR', 700],
    ['noto-serif-kr', 'NotoSerifKR', 700], ['noto-serif-kr', 'NotoSerifKR', 900]];
  return Promise.all(specs.map(async ([fam, name, w]) => ({
    name, weight: w, style: 'normal', data: await fetch(FONT(fam, w)).then((r) => r.arrayBuffer()),
  })));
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

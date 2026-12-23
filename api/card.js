// GET /api/card?date=YYYY-MM-DD  → 1080x1350 PNG (기본: 내일, KST)
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { getForecast, getHoliday, kstDate } from './_forecast.js';
import { cardTree, holidayTree, storyTree, storyHoliday } from './_render.js';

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
    const hq = searchParams.get('holiday'), force = hq === '1' ? true : hq === '0' ? false : undefined;
    const [rows, hol, fonts] = await Promise.all([getForecast(date), getHoliday(date, { force }), loadFonts()]);
    const story = searchParams.get('fmt') === 'story', H = story ? 1920 : 1350;
    const tree = story ? (hol.holiday ? storyHoliday(date, hol) : storyTree(date, rows)) : (hol.holiday ? holidayTree(date, hol) : cardTree(date, rows));
    const svg = await satori(tree, { width: 1080, height: H, fonts });
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1080 } }).render().asPng();
    return new Response(png, {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=600' },
    });
  } catch (e) {
    return new Response(`card error: ${e.message}`, { status: 502 });
  }
}

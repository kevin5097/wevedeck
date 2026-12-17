// GET /api/webcams → Windy Webcams API(v3)에서 한국 웹캠을 모두 받아, SWELLPRESS 해변과 가까운 캠을 고른다.
// 환경변수 WINDY_API_KEY 필요. 이미지 URL은 무료 등급에서 10분 뒤 만료된다(Windy 약관: 이미지는 Windy 링크와 함께 표시).
import '../spots.js';

const SPOTS = globalThis.WAVESPOTS;
const EP = 'https://api.windy.com/webcams/api/v3/webcams';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
function km(a, b, c, d) { const R = 6371, r = Math.PI / 180; const x = (c - a) * r, y = (d - b) * r;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }

export async function GET(req) {
  const key = process.env.WINDY_API_KEY;
  if (!key) return json({ ok: false, reason: 'no_key' });
  const maxKm = Number(new URL(req.url).searchParams.get('km') || 5);
  const all = [];
  let total = null, err = null;
  for (let offset = 0; offset < 1000; offset += 50) {
    const r = await fetch(`${EP}?countries=KR&limit=50&offset=${offset}&include=location,images,urls,categories`, { headers: { 'x-windy-api-key': key } });
    if (!r.ok) { err = `${r.status} ${(await r.text()).slice(0, 160)}`; break; }
    const j = await r.json();
    total = j.total ?? total;
    const w = j.webcams || [];
    all.push(...w);
    if (w.length < 50) break;
  }
  const cams = all.map((w) => {
    const L = w.location || {};
    let near = null, d = 1e9;
    SPOTS.forEach((s) => { const k = km(s.lat, s.lon, L.latitude, L.longitude); if (k < d) { d = k; near = s.name; } });
    return { id: w.webcamId, title: w.title, status: w.status, city: L.city, region: L.region, lat: L.latitude, lon: L.longitude,
      categories: (w.categories || []).map((c) => c.id || c.name), updated: w.lastUpdatedOn,
      nearSpot: near, km: Math.round(d * 10) / 10, preview: w.images?.current?.preview || null, page: w.urls?.detail || null };
  });
  const nearSpots = cams.filter((c) => c.km <= maxKm).sort((a, b) => a.km - b.km);
  const beachish = cams.filter((c) => c.categories.some((x) => /beach|coast|sea|water|harbor|island/i.test(String(x))));
  return json({ ok: !err, err, total, fetched: cams.length, nearSpots, beachCategoryCount: beachish.length,
    beachish: beachish.map(({ preview, ...c }) => c) });
}

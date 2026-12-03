// WAVEDECK 일일 파도 카드 — 공통 예보 로직
// Open-Meteo Marine + Forecast API (키 불필요). 5개 해변 / 지정일 오전(06~12시) 기준.

export const BEACHES = [
  // 좌표·facing(해변이 바라보는 방위°)은 index.html SPOTS와 동일. Marine API가 가장 가까운 바다 격자를 자동 선택.
  { id: 'jukdo',     name: '죽도',   region: '양양', lat: 38.0233, lon: 128.7167, facing: 95 },
  { id: 'seorak',    name: '설악',   region: '양양', lat: 38.1520, lon: 128.6180, facing: 90 },
  { id: 'mallipo',   name: '만리포', region: '태안', lat: 36.7900, lon: 126.1450, facing: 270 },
  { id: 'songjeong', name: '송정',   region: '부산', lat: 35.1790, lon: 129.1990, facing: 135 },
  { id: 'jungmun',   name: '중문',   region: '제주', lat: 33.2450, lon: 126.4100, facing: 190 },
];

const MORNING = [6, 7, 8, 9, 10, 11, 12];
const DIRS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

// KST 기준 YYYY-MM-DD (offsetDays: 0=오늘, 1=내일)
export function kstDate(offsetDays = 1) {
  const d = new Date(Date.now() + 9 * 3600e3 + offsetDays * 86400e3);
  return d.toISOString().slice(0, 10);
}

export function dateLabel(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const w = WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return { short: `${m}.${d} (${w})`, long: `${m}월 ${d}일(${w})` };
}

const avg = (a) => {
  const v = a.filter((x) => x != null && !Number.isNaN(x));
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const dirName = (deg) => DIRS[Math.round(deg / 45) % 8];

// 원형 평균(풍향)
function avgDir(degs) {
  const v = degs.filter((x) => x != null);
  if (!v.length) return null;
  const s = v.reduce((a, d) => a + Math.sin((d * Math.PI) / 180), 0);
  const c = v.reduce((a, d) => a + Math.cos((d * Math.PI) / 180), 0);
  return ((Math.atan2(s, c) * 180) / Math.PI + 360) % 360;
}

// 0~10점. 파고 4 + 주기 3 + 바람 3
export function score({ wave, period, wind, windDir, facing }) {
  if (wave == null) return null;
  let h;
  if (wave < 0.3) h = 0;
  else if (wave < 0.5) h = 1.5;
  else if (wave < 0.8) h = 2.5;
  else if (wave <= 1.8) h = 4;
  else if (wave <= 2.5) h = 3;
  else h = 1.5; // 과도한 파고
  const p = period == null ? 1 : period < 5 ? 0 : period < 6 ? 0.8 : period < 7 ? 1.5 : period < 9 ? 2.3 : 3;
  let w = 1.5;
  if (wind != null) {
    // 바람이 불어오는 방향이 해변 반대편(육지)일수록 offshore
    const off = windDir == null ? 90 : angDiff(windDir, (facing + 180) % 360); // 0=완전 offshore
    const speedPen = wind < 3 ? 0 : wind < 6 ? 1 : wind < 9 ? 2 : 3;
    const dirBonus = off < 60 ? 0.5 : off > 120 ? -0.5 : 0;
    w = Math.max(0, Math.min(3, 3 - speedPen + dirBonus));
  }
  // 파고가 작으면 주기·바람이 좋아도 점수 상한 제한
  const total = Math.min(h + p + w, h * 2 + 1);
  return Math.round(total * 10) / 10;
}

export function grade(s) {
  if (s == null) return { label: '정보없음', color: '#5b6b75' };
  if (s >= 8) return { label: '굿', color: '#22d3a6' };
  if (s >= 6) return { label: '좋음', color: '#4fb3ff' };
  if (s >= 4) return { label: '탈만함', color: '#f5c451' };
  return { label: '쉬어요', color: '#7d8b94' };
}

export async function getForecast(date = kstDate(1)) {
  const lat = BEACHES.map((b) => b.lat).join(',');
  const lon = BEACHES.map((b) => b.lon).join(',');
  const common = `latitude=${lat}&longitude=${lon}&timezone=Asia%2FSeoul&start_date=${date}&end_date=${date}`;
  const marineUrl = `https://marine-api.open-meteo.com/v1/marine?${common}&hourly=wave_height,wave_period,swell_wave_height,swell_wave_period,sea_surface_temperature`;
  const windUrl = `https://api.open-meteo.com/v1/forecast?${common}&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms`;

  const [mRes, wRes] = await Promise.all([fetch(marineUrl), fetch(windUrl)]);
  if (!mRes.ok || !wRes.ok) throw new Error(`Open-Meteo 오류 ${mRes.status}/${wRes.status}`);
  let marine = await mRes.json();
  let wind = await wRes.json();
  if (!Array.isArray(marine)) marine = [marine];
  if (!Array.isArray(wind)) wind = [wind];

  return BEACHES.map((b, i) => {
    const mh = marine[i]?.hourly || {};
    const wh = wind[i]?.hourly || {};
    const idx = (mh.time || wh.time || [])
      .map((t, k) => [Number(t.slice(11, 13)), k])
      .filter(([hr]) => MORNING.includes(hr))
      .map(([, k]) => k);
    const pick = (arr) => idx.map((k) => arr?.[k]);
    const wave = avg(pick(mh.wave_height));
    const period = avg(pick(mh.swell_wave_period)) ?? avg(pick(mh.wave_period));
    const windSpd = avg(pick(wh.wind_speed_10m));
    const windDir = avgDir(pick(wh.wind_direction_10m));
    const sst = avg(pick(mh.sea_surface_temperature));
    const s = score({ wave, period, wind: windSpd, windDir, facing: b.facing });
    const offshore = windDir != null && angDiff(windDir, (b.facing + 180) % 360) < 60;
    return {
      ...b,
      wave, period, wind: windSpd, windDir, sst, score: s, grade: grade(s), offshore,
      windText: windSpd == null ? '-' : `${dirName(windDir)}풍 ${windSpd.toFixed(0)}m/s`,
    };
  });
}

const f1 = (x, unit) => (x == null ? '-' : `${x.toFixed(1)}${unit}`);
const f0 = (x, unit) => (x == null ? '-' : `${x.toFixed(0)}${unit}`);
export { f1, f0 };

export function buildCaption(date, rows) {
  const { long } = dateLabel(date);
  const best = [...rows].filter((r) => r.score != null).sort((a, b) => b.score - a.score)[0];
  const lines = rows.map(
    (r) => `${r.name}(${r.region}) ${f1(r.wave, 'm')} · ${f0(r.period, 's')} · ${r.windText}${r.offshore ? '(오프쇼어)' : ''} → ${r.score == null ? '-' : r.score.toFixed(1)} ${r.grade.label}`
  );
  const tags = '#서핑 #서핑예보 #파도 #양양서핑 #죽도해변 #설악해변 #만리포 #송정해수욕장 #중문색달해변 #wavedeck #surfkorea';
  return [
    `🌊 ${long} 아침 파도 — WAVEDECK`,
    '',
    ...lines,
    '',
    best ? `👉 내일 추천: ${best.name} (${best.score.toFixed(1)}점)` : '',
    '오전 6~12시 평균 · Open-Meteo 모델 예보라 현장과 차이가 있을 수 있어요.',
    '실시간 체크인은 프로필 링크에서 🏄',
    '',
    tags,
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

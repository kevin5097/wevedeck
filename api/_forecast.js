// SWELLPRESS 일일 파도 카드 — 예보 수집 + 점수
// 점수는 앱과 같은 엔진(/score.js)을 그대로 사용한다. 지형 프로필(Supabase)도 앱과 동일하게 반영.
import '../score.js';
import '../spots.js';
import '../national.js';
import { getBuoys } from './_buoys.js';

const S = globalThis.WAVESCORE;
const N = globalThis.WAVENATIONAL;

export const BEACHES = [
  // spot = 앱(index.html SPOTS)의 해변 이름(프로필 키), 좌표·facing 동일
  { id: 'jukdo',     spot: '죽도',       name: '죽도',   region: '양양', lat: 37.9714, lon: 128.7588, facing: 95 },
  { id: 'seorak',    spot: '설악',       name: '설악',   region: '양양', lat: 38.1300, lon: 128.6285, facing: 70 },
  { id: 'mallipo',   spot: '만리포',     name: '만리포', region: '태안', lat: 36.7900, lon: 126.1450, facing: 270 },
  { id: 'songjeong', spot: '송정',       name: '송정',   region: '부산', lat: 35.1790, lon: 129.1990, facing: 135 },
  { id: 'jungmun',   spot: '중문색달',   name: '중문',   region: '제주', lat: 33.2450, lon: 126.4100, facing: 190 },
];

const SUPABASE = { url: 'https://lgrgsvoxdzzbbrxbnalx.supabase.co', key: 'sb_publishable_2-T72SgnioMi0y3UJ2gaEQ_urpoAq-Q' };
const MVARS = 'wave_height,wave_direction,wave_period,wind_wave_height,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature,sea_level_height_msl';
const DIRS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export function kstDate(offsetDays = 1) {
  return new Date(Date.now() + 9 * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);
}
export function dateLabel(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const w = WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return { short: `${m}.${d} (${w})`, long: `${m}월 ${d}일(${w})` };
}
const dirName = (deg) => (deg == null ? '' : DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]);

// 앱 verdict 등급별 색 (A안 Paper & Ink)
const GRADE_COLOR = { great: '#c23b22', good: '#141210', fair: '#f3efe6', poor: '#ddd6c8', flat: '#ddd6c8', none: '#ddd6c8' };
const GRADE_INK = { great: '#f3efe6', good: '#f3efe6', fair: '#141210', poor: '#5f594f', flat: '#5f594f', none: '#5f594f' };

async function loadProfiles() {
  try {
    const list = BEACHES.map((b) => `"${b.spot}"`).join(',');
    const r = await fetch(`${SUPABASE.url}/rest/v1/spot_profiles?spot=in.(${encodeURIComponent(list)})`, {
      headers: { apikey: SUPABASE.key },
    });
    if (!r.ok) return {};
    const rows = await r.json();
    const map = {};
    (rows || []).forEach((row) => (map[row.spot] = S.profileFromRow(row)));
    return map;
  } catch {
    return {};
  }
}

// 앱과 같은 범위(오늘부터 4일) 자료로 점수·물때 범위를 계산한 뒤 target 날짜만 사용
export async function getForecast(date = kstDate(1)) {
  const lat = BEACHES.map((b) => b.lat).join(',');
  const lon = BEACHES.map((b) => b.lon).join(',');
  const q = `latitude=${lat}&longitude=${lon}&timezone=Asia%2FSeoul&forecast_days=4`;
  const [mRes, wRes, profiles] = await Promise.all([
    fetch(`https://marine-api.open-meteo.com/v1/marine?${q}&hourly=${MVARS}`),
    fetch(`https://api.open-meteo.com/v1/forecast?${q}&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms`),
    loadProfiles(),
  ]);
  if (!mRes.ok || !wRes.ok) throw new Error(`Open-Meteo 오류 ${mRes.status}/${wRes.status}`);
  let marine = await mRes.json();
  let wind = await wRes.json();
  if (!Array.isArray(marine)) marine = [marine];
  if (!Array.isArray(wind)) wind = [wind];

  return BEACHES.map((b, i) => {
    const mh = marine[i]?.hourly || {};
    const wh = wind[i]?.hourly || {};
    const pf = profiles[b.spot] || null;
    const wi = {};
    (wh.time || []).forEach((t, k) => (wi[t] = k));
    const tideAll = (mh.sea_level_height_msl || []).filter((v) => v != null);
    const tmin = tideAll.length ? Math.min(...tideAll) : null;
    const tmax = tideAll.length ? Math.max(...tideAll) : null;

    const rows = (mh.time || []).map((t, k) => {
      const j = wi[t];
      const ws = j == null ? null : wh.wind_speed_10m?.[j];
      const wd = j == null ? null : wh.wind_direction_10m?.[j];
      const h = mh.wave_height?.[k];
      const sc = S.scoreHour({
        h, p: mh.wave_period?.[k], ws, wd, swD: mh.swell_wave_direction?.[k], waveDir: mh.wave_direction?.[k],
        swH: mh.swell_wave_height?.[k], wwH: mh.wind_wave_height?.[k], tide: mh.sea_level_height_msl?.[k],
        tmin, tmax, facing: b.facing, pf,
      });
      return { t, date: t.slice(0, 10), hour: +t.slice(11, 13), wave: h, period: mh.wave_period?.[k],
        wind: ws, windDir: wd, sst: mh.sea_surface_temperature?.[k], ...sc };
    });

    // 토요일판은 '주말판' — 토·일 중 가장 좋은 시간
    const dates = [date];
    if (N.dow(date) === 6) { const [y, m, d] = date.split('-').map(Number); dates.push(new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)); }
    let best = null;
    for (const dt of dates) { const b = S.bestOfDay(rows.filter((r) => r.date === dt)); if (b && (!best || b.s > best.s)) best = b; }
    const key = S.verdictKey(best?.s ?? null);
    return {
      ...b,
      hasProfile: !!pf,
      best,
      hour: best?.hour ?? null,
      dayTag: best && dates.length > 1 ? N.DOW[N.dow(best.date)] : '',
      comment: best ? N.comment({ score: best.s, best }) : '',
      wave: best?.wave ?? null,
      period: best?.period ?? null,
      sst: best?.sst ?? null,
      score: best?.s ?? null,
      verdict: S.verdict(best?.s ?? null),
      grade: { key, color: GRADE_COLOR[key], ink: GRADE_INK[key] },
      relLabel: best?.rel?.label ?? '',
      offshore: best?.rel?.cls === 'off',
      windText: best?.wind == null ? '-' : best.wind < 1 ? '무풍' : `${dirName(best.windDir)}풍 ${best.wind.toFixed(0)}m/s`,
    };
  });
}

export const f1 = (x, unit) => (x == null ? '-' : `${x.toFixed(1)}${unit}`);
export const f0 = (x, unit) => (x == null ? '-' : `${Math.round(x)}${unit}`);
export const hh = (h, day) => (h == null ? '-' : `${day ? day + ' ' : ''}${String(h).padStart(2, '0')}시`);
export const edition = (date) => ({ label: N.issueLabel(date), weekend: N.dow(date) === 6 });
export const isExtra = (r) => N.isExtra(r);

// 현재 풍랑특보 한 줄 (warn = /api/warnings 응답)
export function warnLine(rows, warn) {
  if (!warn || !warn.bySpot) return '';
  const hits = rows.map((r) => ({ r, w: warn.bySpot[r.spot] })).filter((x) => x.w);
  if (!hits.length) return '';
  const t = warn.tmFc && warn.tmFc.length >= 12 ? `${+warn.tmFc.slice(4, 6)}.${+warn.tmFc.slice(6, 8)} ${warn.tmFc.slice(8, 10)}:${warn.tmFc.slice(10, 12)}` : '';
  const byZone = {};
  hits.forEach(({ r, w }) => { (byZone[`${w.zone} 풍랑${w.level}`] ??= []).push(r.name); });
  return `[특보] 현재 ${Object.entries(byZone).map(([z, n]) => `${n.join('·')}(${z})`).join(', ')}${t ? ` — 기상청 ${t} 발표 기준` : ''}. 특보 구역에서는 수상레저활동이 제한됩니다.`;
}
export function preLine(rows, warn) {
  if (!warn || !warn.preBySpot) return '';
  const hits = rows.filter((r) => !(warn.bySpot || {})[r.spot] && warn.preBySpot[r.spot]);
  if (!hits.length) return '';
  const by = {};
  hits.forEach((r) => { const p = warn.preBySpot[r.spot]; (by[`${p.zone} ${p.when.replace(/^\d+월\s*/, '')}`] ??= []).push(r.name); });
  return `[예비특보] ${Object.entries(by).map(([z, n]) => `${n.join('·')}(${z})`).join(', ')} 풍랑특보 발효 예정.`;
}

export function buildCaption(date, rows, warn) {
  const { long } = dateLabel(date);
  const ed = edition(date);
  const sorted = [...rows].filter((r) => r.score != null).sort((a, b) => b.score - a.score);
  const top = sorted[0];
  const extra = isExtra(top);
  const head = `SWELLPRESS ${ed.label} · ${long}${ed.weekend ? ' 주말판' : ''}${extra ? ' · 호외' : ''}`;
  const cover = top ? `[커버] ${top.name}(${top.region}) ${top.score.toFixed(1)} ${top.verdict}\n${top.dayTag ? top.dayTag + '요일 ' : ''}${top.comment}` : '';
  const lines = rows.map((r) =>
    r.score == null
      ? `${r.name} — 자료 없음`
      : `${r.name}(${r.region}) ${hh(r.hour, r.dayTag)} · ${f1(r.wave, 'm')} ${f0(r.period, '초')} · ${r.windText}${r.offshore ? ' 오프쇼어' : ''} → ${r.score.toFixed(1)}`
  );
  const tags = '#서핑 #서핑예보 #파도 #양양서핑 #강릉서핑 #부산서핑 #제주서핑 #태안서핑 #swellpress #파도일간지';
  return [
    head,
    '',
    cover,
    '',
    `— 전국 TOP 5 · 베스트 타임${ed.weekend ? ' (토·일)' : ''} —`,
    ...lines,
    '',
    '현장 통신원 제보는 프로필 링크에서. 예보가 빗나가면 다음 호에 정정합니다.',
    'Open-Meteo 예측치 기반 · 매일 오후 5시 발행',
    '',
    tags,
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

/* ===== 휴간: 다음 날 전국(전체 해변) 1위가 4.5 미만이면 카드·캡션을 휴간판으로 ===== */
export const HOLIDAY_MIN = 4.5;
const addDay = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export async function getHoliday(date = kstDate(1), opts = {}) {
  const nat = opts.nat || await N.load({ force: true, supabase: SUPABASE, buoys: (await getBuoys()).list });
  const topOf = (dates) => {
    let top = null, rideable = 0;
    for (const { spot, rows } of nat.computed) {
      let b = null;
      for (const dt of dates) { const x = S.bestOfDay(rows.filter((r) => r.date === dt)); if (x && (!b || x.s > b.s)) b = x; }
      if (!b) continue;
      if (b.s >= HOLIDAY_MIN) rideable++;
      if (!top || b.s > top.best.s) top = { spot, best: b };
    }
    return top && { name: top.spot.name, region: top.spot.region, score: top.best.s, wave: top.best.wave, period: top.best.period, hour: top.best.hour, date: top.best.date, verdict: S.verdict(top.best.s), rideable, total: nat.computed.length };
  };
  const dates = N.dow(date) === 6 ? [date, addDay(date, 1)] : [date];
  const top = topOf(dates);
  let next = null;
  const lastDate = nat.computed[0]?.rows.at(-1)?.date;
  for (let d = addDay(dates.at(-1), 1); lastDate && d <= lastDate; d = addDay(d, 1)) {
    const t = topOf([d]); if (t && t.score >= HOLIDAY_MIN) { next = t; break; }
  }
  const holiday = opts.force === true || (opts.force !== false && !!top && top.score < HOLIDAY_MIN);
  return { holiday, top, next, dates, total: nat.computed.length };
}
const sizeWord = (h) => (h == null ? '' : h < 0.2 ? '장판' : h < 0.3 ? '발목' : h < 0.5 ? '무릎 아래' : h < 0.7 ? '무릎~허벅지' : '허리 안팎');
export function holidayCaption(date, hol) {
  const { long } = dateLabel(date);
  const ed = edition(date), t = hol.top, n = hol.next;
  const nextLine = n ? `다음 파도는 ${dateLabel(n.date).long} 예상. ${n.name}(${n.region}) ${n.score.toFixed(1)}점, ${f1(n.wave, 'm')} ${f0(n.period, '초')}.` : '앞으로 며칠은 예보 범위 안에 탈 만한 날이 보이지 않습니다.';
  return [
    `SWELLPRESS ${ed.label} · ${long}${ed.weekend ? ' 주말판' : ''} · 휴간`,
    '',
    `${ed.weekend ? '이번 주말' : '내일'}은 전국 ${hol.total}개 해변 가운데 탈 만한 곳이 없어 한 호 쉬어 갑니다.`,
    t ? `가장 나은 곳도 ${t.name}(${t.region}) ${t.score.toFixed(1)}점, ${f1(t.wave, 'm')} ${sizeWord(t.wave)} 수준입니다.` : '',
    '',
    nextLine,
    '예보가 바뀌면 다음 호에서 바로 알려드립니다.',
    '',
    'Open-Meteo 예측치 기반 · 매일 오후 5시 발행',
    '',
    '#서핑 #서핑예보 #파도 #양양서핑 #겨울서핑 #swellpress #파도일간지',
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

/* ===== 발행판: 전국(전체 해변) 기준 상위 n곳으로 카드·캡션 행을 만든다 (12/23~) ===== */
export async function getEdition(date = kstDate(1), opts = {}) {
  const nat = await N.load({ force: true, supabase: SUPABASE, buoys: (await getBuoys()).list });
  const dates = N.dow(date) === 6 ? [date, addDay(date, 1)] : [date];
  const rows = nat.computed.map(({ spot, rows: hrs, hasProfile }) => {
    let best = null;
    for (const dt of dates) { const b = S.bestOfDay(hrs.filter((r) => r.date === dt)); if (b && (!best || b.s > best.s)) best = b; }
    const key = S.verdictKey(best?.s ?? null);
    return {
      spot: spot.name, name: spot.name, region: spot.region, lat: spot.lat, lon: spot.lon, facing: spot.facing,
      hasProfile, best, hour: best?.hour ?? null,
      dayTag: best && dates.length > 1 ? N.DOW[N.dow(best.date)] : '',
      comment: best ? N.comment({ score: best.s, best }) : '',
      wave: best?.wave ?? null, period: best?.period ?? null, sst: best?.sst ?? null,
      score: best?.s ?? null, verdict: S.verdict(best?.s ?? null),
      grade: { key, color: GRADE_COLOR[key], ink: GRADE_INK[key] },
      relLabel: best?.rel?.label ?? '', offshore: best?.rel?.cls === 'off',
      windText: best?.wind == null ? '-' : best.wind < 1 ? '무풍' : `${dirName(best.windDir)}풍 ${best.wind.toFixed(0)}m/s`,
    };
  }).filter((r) => r.score != null).sort((a, b) => b.score - a.score).slice(0, opts.top || 5);
  const hol = await getHoliday(date, { force: opts.force, nat });
  return { rows, hol };
}

/* ===== 쓰레드용 짧은 글 (매일 17시 텔레그램에 같이 보냄) ===== */
export function threadsText(date, rows, hol) {
  const { long } = dateLabel(date), ed = edition(date);
  const when = ed.weekend ? '이번 주말' : '내일';
  const link = 'swellpress.vercel.app/?ref=threads';
  if (hol.holiday) {
    const t = hol.top, n = hol.next;
    return [
      `${long} ${ed.weekend ? '주말판' : ''} 휴간합니다.`.replace('  ', ' '),
      `${when}은 전국 ${hol.total}개 해변 중 탈 만한 곳이 없습니다. 가장 나은 곳도 ${t.name} ${t.score.toFixed(1)}점, ${f1(t.wave, 'm')}.`,
      n ? `다음 파도는 ${dateLabel(n.date).long}, ${n.name}(${n.region}) ${n.score.toFixed(1)}점 예상.` : '예보 범위 안에는 아직 다음 파도가 안 보입니다.',
      '', link,
    ].join('\n');
  }
  const [a, b, c] = rows;
  const wind = (!a.windText || a.windText === '-') ? '' : (a.relLabel && a.relLabel !== a.windText && !a.windText.includes(a.relLabel)) ? `, ${a.windText} ${a.relLabel}` : `, ${a.windText}`;
  return [
    `${when} 파도 1위는 ${a.name}(${a.region}) ${a.score.toFixed(1)}점, ${a.verdict}.`,
    `${hh(a.hour, a.dayTag)} ${f1(a.wave, 'm')} ${f0(a.period, '초')}${wind}.`,
    [b, c].filter(Boolean).map((r, i) => `${i + 2}위 ${r.name} ${r.score.toFixed(1)}`).join(' · '),
    '', `전체 순위 ${link}`,
  ].join('\n');
}

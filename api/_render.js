// 카드 레이아웃 (satori 요소 트리). 블랙·브라운·화이트 톤.
import { dateLabel, f1, f0, hh } from './_forecast.js';

const h = (type, style, ...children) => ({
  type,
  props: { style: { display: 'flex', ...style }, children: children.flat().filter((c) => c != null && c !== false) },
});

const C = { bg: '#0f0d0b', bg2: '#1d1915', line: '#2f2822', text: '#f3eee6', sub: '#a39788', accent: '#c9a27e', cream: '#e9dcc7' };

function stat(label, value, w) {
  return h('div', { flexDirection: 'column', width: w },
    h('div', { fontSize: 22, color: C.sub, fontWeight: 400 }, label),
    h('div', { fontSize: 36, color: C.text, fontWeight: 700, marginTop: 2 }, value));
}

function row(r, best) {
  const g = r.grade;
  return h('div', {
    alignItems: 'center', padding: '24px 30px', marginBottom: 16, borderRadius: 22,
    background: best ? 'rgba(201,162,126,0.10)' : 'rgba(243,238,230,0.03)',
    border: best ? `2px solid ${C.accent}` : `2px solid ${C.line}`,
  },
    h('div', { flexDirection: 'column', width: 196 },
      h('div', { fontSize: 44, fontWeight: 900, color: C.text }, r.name),
      h('div', { fontSize: 22, color: best ? C.accent : C.sub, marginTop: 2 }, r.region + (best ? ' · 추천' : ''))),
    stat('베스트', hh(r.hour), 128),
    stat('파고', f1(r.wave, 'm'), 128),
    stat('주기', f0(r.period, 's'), 100),
    h('div', { flexDirection: 'column', width: 190 },
      h('div', { fontSize: 22, color: C.sub }, r.relLabel ? `바람 · ${r.relLabel}` : '바람'),
      h('div', { fontSize: 30, color: C.text, fontWeight: 700, marginTop: 6 }, r.windText)),
    h('div', { flexDirection: 'column', alignItems: 'center', justifyContent: 'center', marginLeft: 'auto', width: 150, height: 116, borderRadius: 20, background: g.color },
      h('div', { fontSize: 48, fontWeight: 900, color: g.ink, lineHeight: 1 }, r.score == null ? '-' : r.score.toFixed(1)),
      h('div', { fontSize: 21, fontWeight: 700, color: g.ink, marginTop: 8 }, r.verdict)));
}

export function cardTree(date, rows) {
  const { short } = dateLabel(date);
  const best = [...rows].filter((r) => r.score != null).sort((a, b) => b.score - a.score)[0];
  const sstVals = rows.filter((r) => r.sst != null);
  return h('div', {
    width: 1080, height: 1350, padding: '70px 60px 56px',
    backgroundImage: `linear-gradient(170deg, ${C.bg} 0%, ${C.bg2} 100%)`, fontFamily: 'NotoSansKR', color: C.text,
  },
    h('div', { width: 960, height: 1224, flexDirection: 'column' },
      h('div', { alignItems: 'flex-end', justifyContent: 'space-between' },
        h('div', { flexDirection: 'column' },
          h('div', { fontSize: 28, fontWeight: 700, color: C.accent, letterSpacing: 8 }, 'WAVEDECK'),
          h('div', { fontSize: 72, fontWeight: 900, marginTop: 8, color: C.cream }, `${short} 파도`)),
        h('div', { fontSize: 22, color: C.sub, marginBottom: 14 }, '해변별 베스트 타임 · 05–19시')),
      h('div', { width: 960, height: 2, background: C.line, margin: '32px 0 28px' }),
      h('div', { flexDirection: 'column' }, rows.map((r) => row(r, best && r.id === best.id))),
      h('div', { marginTop: 'auto', justifyContent: 'space-between', alignItems: 'center', fontSize: 23, color: C.sub },
        h('div', {}, sstVals.length ? `수온 ${sstVals.map((r) => `${r.name} ${f0(r.sst, '°')}`).join(' · ')}` : ''),
        h('div', { color: C.text, fontWeight: 700 }, '@wavedeck_'))));
}

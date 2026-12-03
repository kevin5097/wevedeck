// 카드 레이아웃 (satori 요소 트리). JSX 없이 순수 객체로 작성.
import { dateLabel, f1, f0 } from './_forecast.js';

const h = (type, style, ...children) => ({
  type,
  props: { style: { display: 'flex', ...style }, children: children.flat().filter((c) => c != null && c !== false) },
});

const C = { bg: '#04141d', bg2: '#0b2f42', line: 'rgba(255,255,255,0.10)', text: '#eaf4f8', sub: '#8fb0bf', accent: '#4fd1ff' };

function stat(label, value) {
  return h('div', { flexDirection: 'column', width: 150 },
    h('div', { fontSize: 22, color: C.sub, fontWeight: 400 }, label),
    h('div', { fontSize: 38, color: C.text, fontWeight: 700, marginTop: 2 }, value));
}

function row(r, best) {
  const g = r.grade;
  return h('div', {
    alignItems: 'center', padding: '26px 34px', marginBottom: 18, borderRadius: 28,
    background: best ? 'rgba(79,209,255,0.12)' : 'rgba(255,255,255,0.04)',
    border: best ? `2px solid ${C.accent}` : `2px solid ${C.line}`,
  },
    h('div', { flexDirection: 'column', width: 200 },
      h('div', { fontSize: 46, fontWeight: 900, color: C.text }, r.name),
      h('div', { fontSize: 24, color: C.sub, marginTop: 2 }, r.region + (best ? ' · 추천' : ''))),
    stat('파고', f1(r.wave, 'm')),
    stat('주기', f0(r.period, 's')),
    h('div', { flexDirection: 'column', width: 210 },
      h('div', { fontSize: 22, color: C.sub }, r.offshore ? '바람 · 오프쇼어' : '바람'),
      h('div', { fontSize: 32, color: C.text, fontWeight: 700, marginTop: 6 }, r.windText)),
    h('div', { flexDirection: 'column', alignItems: 'center', justifyContent: 'center', marginLeft: 'auto', width: 150, height: 120, borderRadius: 24, background: g.color },
      h('div', { fontSize: 50, fontWeight: 900, color: '#04141d', lineHeight: 1 }, r.score == null ? '-' : r.score.toFixed(1)),
      h('div', { fontSize: 24, fontWeight: 700, color: '#04141d', marginTop: 6 }, g.label)));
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
        h('div', { fontSize: 30, fontWeight: 700, color: C.accent, letterSpacing: 6 }, 'WAVEDECK'),
        h('div', { fontSize: 72, fontWeight: 900, marginTop: 8 }, `${short} 아침 파도`)),
      h('div', { fontSize: 24, color: C.sub, marginBottom: 14 }, '06–12시 평균')),
    h('div', { width: 960, height: 2, background: C.line, margin: '34px 0 30px' }),
    h('div', { flexDirection: 'column' }, rows.map((r) => row(r, best && r.id === best.id))),
    h('div', { marginTop: 'auto', justifyContent: 'space-between', alignItems: 'center', fontSize: 24, color: C.sub },
      h('div', {}, sstVals.length ? `수온 ${sstVals.map((r) => `${r.name} ${f0(r.sst, '°')}`).join(' · ')}` : ''),
      h('div', { color: C.text, fontWeight: 700 }, '@wavedeck_'))));
}

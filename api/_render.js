// 카드 레이아웃 (satori 요소 트리). A안 Paper & Ink — 앱과 같은 톤.
import { dateLabel, f1, f0, hh, edition, isExtra } from './_forecast.js';

const h = (type, style, ...children) => ({
  type,
  props: { style: { display: 'flex', ...style }, children: children.flat().filter((c) => c != null && c !== false) },
});

const C = { paper: '#f3efe6', ink: '#141210', dim: '#5f594f', rule: '#cfc8ba', accent: '#c23b22' };
const SERIF = 'NotoSerifKR', SANS = 'NotoSansKR';

function row(r, rank) {
  const g = r.grade;
  return h('div', { alignItems: 'center', padding: '17px 0', borderBottom: `2px solid ${C.rule}` },
    h('div', { width: 64, fontFamily: SERIF, fontWeight: 700, fontSize: 34, color: '#6f685d' }, String(rank).padStart(2, '0')),
    h('div', { flexDirection: 'column', width: 520 },
      h('div', { alignItems: 'baseline' },
        h('div', { fontSize: 44, fontWeight: 700, color: C.ink }, r.name),
        h('div', { fontSize: 24, color: C.dim, marginLeft: 12 }, r.region)),
      h('div', { fontSize: 24, color: C.dim, marginTop: 4 },
        r.score == null ? '자료 없음' : `${hh(r.hour, r.dayTag)} · ${f1(r.wave, 'm')} · ${f0(r.period, '초')} · ${r.windText} ${r.relLabel}`)),
    h('div', { flexDirection: 'column', alignItems: 'flex-end', marginLeft: 'auto' },
      h('div', { fontFamily: SERIF, fontWeight: 900, fontSize: 64, lineHeight: 1, color: g.key === 'great' ? C.accent : C.ink }, r.score == null ? '–' : r.score.toFixed(1)),
      h('div', { fontSize: 22, fontWeight: 700, color: C.ink, marginTop: 6 }, r.verdict)));
}

export function cardTree(date, rows) {
  const { short } = dateLabel(date);
  const sorted = [...rows].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const best = sorted[0];
  const ed = edition(date), extra = isExtra(best);
  const sst = rows.filter((r) => r.sst != null);
  return h('div', { width: 1080, height: 1350, padding: '64px 72px 56px', background: C.paper, fontFamily: SANS, color: C.ink },
    h('div', { width: 936, height: 1230, flexDirection: 'column' },
      h('div', { justifyContent: 'space-between', fontSize: 22, letterSpacing: 2, color: C.dim }, h('div', {}, `국내 파도 일간지 · ${ed.label}`), h('div', {}, '매일 오후 5시 발행')),
      h('div', { borderTop: `5px solid ${C.ink}`, borderBottom: `2px solid ${C.ink}`, padding: '14px 0 10px', marginTop: 12, alignItems: 'baseline', justifyContent: 'space-between' },
        h('div', { fontFamily: SERIF, fontWeight: 900, fontSize: 88, lineHeight: 1 }, 'SWELLPRESS'),
        h('div', { fontFamily: SERIF, fontSize: 30, color: C.dim }, `${short}${ed.weekend ? ' 주말판' : ''}`)),
      best && best.score != null
        ? h('div', { flexDirection: 'column', marginTop: 34 },
            h('div', { fontSize: 22, letterSpacing: 4, color: C.accent, fontWeight: 700 }, extra ? '호외 · 큰 파도 소식' : `COVER STORY · ${ed.weekend ? '주말' : '전국'} 1위`),
            h('div', { alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8 },
              h('div', { flexDirection: 'column' },
                h('div', { fontSize: 26, color: C.dim }, best.region),
                h('div', { fontFamily: SERIF, fontWeight: 900, fontSize: 120, lineHeight: 1.05 }, best.name)),
              h('div', { flexDirection: 'column', alignItems: 'flex-end' },
                h('div', { fontFamily: SERIF, fontWeight: 900, fontSize: 150, lineHeight: 0.9, color: C.accent }, best.score.toFixed(1)),
                h('div', { fontSize: 28, fontWeight: 700, marginTop: 8 }, best.verdict))),
            h('div', { fontFamily: SERIF, fontWeight: 700, fontSize: 30, lineHeight: 1.5, color: C.ink, marginTop: 14 }, `${best.dayTag ? best.dayTag + '요일 ' : ''}${best.comment}`))
        : null,
      h('div', { borderBottom: `3px solid ${C.ink}`, marginTop: 34, paddingBottom: 8, justifyContent: 'space-between', alignItems: 'baseline' },
        h('div', { fontFamily: SERIF, fontWeight: 900, fontSize: 36 }, ed.weekend ? '해변별 베스트 타임 · 토·일' : '해변별 베스트 타임'),
        h('div', { fontSize: 20, color: C.dim }, '05–19시 · SWELLPRESS 점수')),
      h('div', { flexDirection: 'column' }, sorted.slice(1).map((r, i) => row(r, i + 2))),
      h('div', { marginTop: 'auto', justifyContent: 'space-between', alignItems: 'center', fontSize: 22, color: C.dim },
        h('div', {}, sst.length ? `수온 ${sst.map((r) => `${r.name} ${f0(r.sst, '°C')}`).join(' · ')}` : ''),
        h('div', { color: C.ink, fontWeight: 700, fontSize: 26 }, '@swellpress.kr'))));
}

// 휴간판 — 전국 1위가 4.5 미만인 날
export function holidayTree(date, hol) {
  const { short } = dateLabel(date);
  const ed = edition(date), t = hol.top, n = hol.next;
  const stat = (label, big, sub) => h('div', { flexDirection: 'column', width: 300, paddingRight: 20 },
    h('div', { fontSize: 22, color: C.dim }, label),
    h('div', { fontFamily: SERIF, fontWeight: 900, fontSize: 64, lineHeight: 1.1, marginTop: 6 }, big),
    h('div', { fontSize: 22, color: C.dim, marginTop: 4 }, sub));
  return h('div', { width: 1080, height: 1350, padding: '64px 72px 56px', background: C.paper, fontFamily: SANS, color: C.ink },
    h('div', { width: 936, height: 1230, flexDirection: 'column' },
      h('div', { justifyContent: 'space-between', fontSize: 22, letterSpacing: 2, color: C.dim }, h('div', {}, `국내 파도 일간지 · ${ed.label}`), h('div', {}, '매일 오후 5시 발행')),
      h('div', { borderTop: `5px solid ${C.ink}`, borderBottom: `2px solid ${C.ink}`, padding: '14px 0 10px', marginTop: 12, alignItems: 'baseline', justifyContent: 'space-between' },
        h('div', { fontFamily: SERIF, fontWeight: 900, fontSize: 88, lineHeight: 1 }, 'SWELLPRESS'),
        h('div', { fontFamily: SERIF, fontSize: 30, color: C.dim }, `${short}${ed.weekend ? ' 주말판' : ''}`)),
      h('div', { fontSize: 24, color: C.accent, fontWeight: 700, marginTop: 64 }, '알림 · 휴간'),
      h('div', { fontFamily: SERIF, fontWeight: 900, fontSize: 168, lineHeight: 1, marginTop: 12 }, '휴간'),
      h('div', { fontFamily: SERIF, fontWeight: 700, fontSize: 40, lineHeight: 1.45, marginTop: 28 }, `${ed.weekend ? '이번 주말' : '내일'}은 바다가 쉬는 날입니다.`),
      h('div', { fontSize: 28, lineHeight: 1.6, color: C.ink, marginTop: 12, width: 860 }, `전국 ${hol.total}개 해변 가운데 탈 만한 곳이 없어 한 호 쉬어 갑니다.`),
      h('div', { borderTop: `3px solid ${C.ink}`, borderBottom: `2px solid ${C.rule}`, marginTop: 56, padding: '24px 0' },
        stat('전국 최고', t ? t.score.toFixed(1) : '–', t ? `${t.name} · ${f1(t.wave, 'm')}` : ''),
        stat('탈 만한 해변', `${t ? t.rideable : 0}곳`, `4.5점 이상 · ${hol.total}곳 중`),
        stat('판정', t ? t.verdict : '–', 'SWELLPRESS 점수')),
      h('div', { flexDirection: 'column', marginTop: 48 },
        h('div', { fontFamily: SERIF, fontWeight: 900, fontSize: 34 }, '다음 파도'),
        h('div', { fontSize: 30, lineHeight: 1.55, marginTop: 10, width: 900 },
          n ? `${dateLabel(n.date).short} ${n.name}(${n.region}) ${n.score.toFixed(1)}점 예상 · ${f1(n.wave, 'm')} ${f0(n.period, '초')}` : '예보 범위(3일) 안에는 아직 보이지 않습니다.')),
      h('div', { marginTop: 'auto', justifyContent: 'space-between', alignItems: 'center', fontSize: 22, color: C.dim },
        h('div', {}, '예보가 바뀌면 다음 호에서 바로 알려드립니다'),
        h('div', { color: C.ink, fontWeight: 700, fontSize: 26 }, '@swellpress.kr'))));
}

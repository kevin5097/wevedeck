// /api/ride-feedback — 라이딩 분석 베타 테스트 의견.
//   GET                → {ready} 표(sql/ride_feedback.sql)가 준비됐는지. 준비 전에는 페이지가 의견 칸을 숨긴다.
//   POST  body         → 저장하고 {id}를 돌려준다
//   DELETE ?id=<uuid>  → 보낸 사람이 자기 것을 지운다. id는 보낸 브라우저만 안다
// IP와 접속 정보는 저장하지 않는다. 위치 기록은 동의한 경우만, 날짜 없이 경과 시간으로 받는다.
const SB_URL = 'https://lgrgsvoxdzzbbrxbnalx.supabase.co';
const MAX_BODY = 1_500_000, MAX_PTS = 60_000, PER_DAY = 300;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

async function sb(path, init = {}) {
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!key) throw new Error('no_key');
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init,
    headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json', ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) { console.error('ride_feedback', r.status, t.slice(0, 200)); throw new Error('db'); }
  return t ? JSON.parse(t) : null;
}
const sameSite = (req) => { try { return new URL(req.headers.get('origin')).host === (req.headers.get('x-forwarded-host') || req.headers.get('host') || new URL(req.url).host); } catch { return false; } };
const int = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
const text = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const num = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

export function cleanTrack(t) {
  if (t == null) return null;
  const ok = ['s', 'a', 'o'].every((k) => Array.isArray(t[k]) && t[k].length === t.s?.length && t[k].every(Number.isInteger));
  if (!ok || t.s.length < 30 || t.s.length > MAX_PTS) return undefined;
  return { s: t.s, a: t.a, o: t.o };
}
export function cleanRow(b) {
  const actual = int(b?.actual, 300), ours = int(b?.ours, 500), track = cleanTrack(b?.track);
  if (actual == null || ours == null || track === undefined) return null;
  const p = b.params || {};
  return { lang: b.lang === 'en' ? 'en' : 'ko', actual, ours, watch_count: int(b.watch, 500), device: text(b.device, 60), note: text(b.note, 1000),
    params: { on: num(p.on), dur: num(p.dur), dist: num(p.dist), dir: !!p.dir, step: num(p.step), kind: text(p.kind, 8) }, track };
}

import { createHmac, timingSafeEqual } from 'node:crypto';
const ADMIN_HASH = '8c37fb890291d02f01fc192aa8463008293a808ff7b1c33a9e6c711830cc1a63';
function adminOk(req) {
  if (!process.env.SUPABASE_SERVICE_KEY) return false;
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)sp_admin=(\d{1,12})\.([\w-]{43})(?:;|$)/);
  if (!m || +m[1] <= Date.now() / 1000) return false;
  const sig = createHmac('sha256', `${process.env.SUPABASE_SERVICE_KEY}:${ADMIN_HASH}`).update(`sp_admin:${m[1]}`).digest('base64url');
  return timingSafeEqual(Buffer.from(m[2]), Buffer.from(sig));
}
export async function GET(req) {
  // 관리자 페이지용 목록(?admin=1, 로그인 쿠키 필요). 위치 기록은 있는지 여부만 돌려준다.
  if (req && new URL(req.url).searchParams.has('admin')) {
    if (!adminOk(req)) return json({ ok: false, reason: 'auth' }, 401);
    try {
      const rows = await sb('ride_feedback?select=id,created_at,lang,actual,watch_count,ours,device,note,params,t0:track->s->>0&order=created_at.desc&limit=200');
      return json({ ok: true, rows: rows.map(({ t0, ...r }) => ({ ...r, has_track: t0 != null })) });
    } catch { return json({ ok: false, reason: 'error' }, 500); }
  }
  try { await sb('ride_feedback?select=id&limit=1'); return json({ ready: true }); } catch { return json({ ready: false }); }
}
export async function POST(req) {
  if (!sameSite(req)) return json({ ok: false, reason: 'origin' }, 403);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ ok: false, reason: 'too_big' }, 413);
  let row; try { row = cleanRow(JSON.parse(raw)); } catch { row = null; }
  if (!row) return json({ ok: false, reason: 'bad' }, 400);
  try {
    const since = new Date(Date.now() - 86400e3).toISOString();
    const n = (await sb(`ride_feedback?select=id&created_at=gte.${since}&limit=${PER_DAY}`)).length;
    if (n >= PER_DAY) return json({ ok: false, reason: 'busy' }, 429);
    const out = await sb('ride_feedback?select=id', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) });
    return json({ ok: true, id: out[0].id });
  } catch { return json({ ok: false, reason: 'error' }, 500); }
}
export async function DELETE(req) {
  if (!sameSite(req)) return json({ ok: false, reason: 'origin' }, 403);
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return json({ ok: false, reason: 'bad' }, 400);
  try { await sb(`ride_feedback?id=eq.${id}`, { method: 'DELETE' }); return json({ ok: true }); } catch { return json({ ok: false, reason: 'error' }, 500); }
}

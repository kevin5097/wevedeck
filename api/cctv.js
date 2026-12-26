// /api/cctv — 운영자가 휴대폰으로 찍은 해변 웹캠 화면을 받아 AI가 파도를 판독하고 '웹캠 추정' 체크인으로 넣는다.
// 인증: 관리자 로그인 쿠키(admin.html) 또는 헤더 x-cctv-token(= 환경변수 CCTV_TOKEN, iPhone 단축어용).
// 입력: 이미지 원본 바이트(Content-Type: image/*) 또는 JSON {image: base64, media_type, spot?}. ?spot=해변명 으로 해변 지정 가능.
// 이미지는 판독에만 쓰고 저장하지 않는다. 필요 환경변수: ANTHROPIC_API_KEY, SUPABASE_SERVICE_KEY.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import '../spots.js';

const SPOTS = globalThis.WAVESPOTS;
const SB_URL = 'https://lgrgsvoxdzzbbrxbnalx.supabase.co';
const ADMIN_HASH = '8c37fb890291d02f01fc192aa8463008293a808ff7b1c33a9e6c711830cc1a63';
const SIZES = ['장판', '발목', '무릎', '허벅지', '허리', '가슴', '어깨', '머리', '오버헤드'];
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

function sessionOk(req) {
  if (!process.env.SUPABASE_SERVICE_KEY) return false;
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)sp_admin=(\d{1,12})\.([\w-]{43})(?:;|$)/);
  if (!m || +m[1] <= Date.now() / 1000) return false;
  const sig = createHmac('sha256', `${process.env.SUPABASE_SERVICE_KEY}:${ADMIN_HASH}`).update(`sp_admin:${m[1]}`).digest('base64url');
  return timingSafeEqual(Buffer.from(m[2]), Buffer.from(sig));
}
function allowed(req) {
  if (sessionOk(req)) return true;
  const t = req.headers.get('x-cctv-token') || '', env = process.env.CCTV_TOKEN || '';
  if (env && t.length === env.length && timingSafeEqual(Buffer.from(t), Buffer.from(env))) return true;
  const pw = req.headers.get('x-admin-pw') || '';
  return !!pw && createHash('sha256').update(pw).digest('hex') === ADMIN_HASH;
}

async function sb(path, init = {}) {
  const key = process.env.SUPABASE_SERVICE_KEY;
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init,
    headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json', ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}

const PROMPT = (hint) => `한국 해변 서핑 웹캠 화면(휴대폰 캡처)이다. 서핑 예보 사이트의 '현장 통신' 한 줄로 쓸 수 있게 판독하라.
해변 목록(이 중 하나로 고른다): ${SPOTS.map((s) => `${s.region} ${s.name}`).join(', ')}.
참고: 서피비치는 하조대, 설악해변은 설악, 물치해변은 물치, 동호해변은 동호, 갯마을해변은 갯마을, 남애3리는 남애. 정암·송지호·삼포 등 목록에 없는 해변이면 spot을 null로.
${hint ? `운영자가 지정한 해변: ${hint}` : '화면에 적힌 해변 이름(오버레이 글자)으로 판단하라.'}
파도 크기는 서퍼가 서서 보는 기준으로 ${SIZES.join('/')} 중 하나. 원근을 감안하고, 확실하지 않으면 작게 잡아라.
면 상태: 클린(결이 정돈됨)/초피(바람에 잔물결)/정크(흐트러짐). 사람: 한산/보통/붐빔(물에 있는 서퍼 수 기준).
탈 만함: good(탈 만함)/ok(보통)/bad(별로). 안개·야간·화면 깨짐 등으로 바다가 안 보이면 usable=false.
JSON 하나만 출력: {"usable":true,"spot":"해변명 또는 null","size":"","cond":"","crowd":"","rideable":"","confidence":0~1,"reason":"한 문장"}`;

async function judge(b64, media, hint) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error('ANTHROPIC_API_KEY 환경변수가 없습니다'), { code: 'no_ai_key' });
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: process.env.CCTV_MODEL || 'claude-sonnet-5-5', max_tokens: 400,
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: media, data: b64 } }, { type: 'text', text: PROMPT(hint) }] }] }) });
  const j = await r.json();
  if (!r.ok) throw new Error(`AI ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  const text = (j.content || []).map((c) => c.text || '').join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('AI 응답 해석 실패');
  return JSON.parse(m[0]);
}

// 판독 결과 직접 입력(채팅에서 판독한 값을 관리자 페이지에 붙여넣기) — AI 호출 없음
async function manual(list) {
  const exp = new Date(Date.now() + 4 * 3600e3).toISOString(), now = encodeURIComponent(new Date().toISOString());
  const done = [], bad = [];
  for (const a of list.slice(0, 30)) {
    const spot = SPOTS.find((s) => s.name === a.spot)?.name;
    if (!spot) { bad.push(a?.spot ? `${a.spot}(목록에 없는 해변)` : '해변 이름 없음'); continue; }
    const row = { spot, size_label: SIZES.includes(a.size) ? a.size : null, cond_label: ['클린', '초피', '정크'].includes(a.cond) ? a.cond : null,
      crowd: ['한산', '보통', '붐빔'].includes(a.crowd) ? a.crowd : null, rideable: ['good', 'ok', 'bad'].includes(a.rideable) ? a.rideable : 'ok',
      note: `웹캠 추정 · ${String(a.note || '').slice(0, 80)}`, verified: false, dist_m: null, source: 'cctv', client_id: 'swellpress-cctv', expires_at: exp };
    try {
      await sb(`surf_checkins?source=eq.cctv&spot=eq.${encodeURIComponent(spot)}&expires_at=gt.${now}`, { method: 'DELETE' });
      await sb('surf_checkins', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      done.push(spot);
    } catch (e) { bad.push(`${spot}(${e.message.slice(0, 60)})`); }
  }
  return json({ ok: done.length > 0, done, bad, message: `등록 ${done.length}곳${done.length ? ': ' + done.join(', ') : ''}${bad.length ? ` · 실패 ${bad.join(', ')}` : ''}` });
}

export async function POST(req) {
  if (!allowed(req)) return json({ ok: false, reason: 'auth' }, 401);
  const url = new URL(req.url);
  let b64, media, hint = url.searchParams.get('spot') || '';
  const ct = req.headers.get('content-type') || '';
  if (ct.startsWith('image/')) { b64 = Buffer.from(await req.arrayBuffer()).toString('base64'); media = ct.split(';')[0]; }
  else { const b = await req.json().catch(() => ({}));
    if (Array.isArray(b.manual)) return manual(b.manual);
    b64 = (b.image || '').replace(/^data:[^,]+,/, ''); media = b.media_type || 'image/jpeg'; hint = hint || b.spot || ''; }
  if (!b64) return json({ ok: false, reason: '이미지가 없습니다' }, 400);
  if (!/^image\/(jpeg|png|webp|gif)$/.test(media)) media = 'image/jpeg';
  if (b64.length > 6.5e6) return json({ ok: false, reason: '이미지가 너무 큽니다(4MB 이하로 줄여 주세요)' }, 413);

  let a;
  try { a = await judge(b64, media, hint); } catch (e) { return json({ ok: false, reason: e.code || 'ai', error: e.message }, 502); }
  const spot = SPOTS.find((s) => s.name === hint) ? hint : SPOTS.find((s) => s.name === a.spot)?.name;
  if (!a.usable) return json({ ok: false, reason: '판독 불가', ai: a });
  if (!spot) return json({ ok: false, reason: '해변을 알 수 없음 — ?spot=해변명으로 지정하세요', ai: a });
  const row = { spot, size_label: SIZES.includes(a.size) ? a.size : null, cond_label: ['클린', '초피', '정크'].includes(a.cond) ? a.cond : null,
    crowd: ['한산', '보통', '붐빔'].includes(a.crowd) ? a.crowd : null, rideable: ['good', 'ok', 'bad'].includes(a.rideable) ? a.rideable : 'ok',
    note: `웹캠 추정 · ${String(a.reason || '').slice(0, 80)}`, verified: false, dist_m: null, source: 'cctv', client_id: 'swellpress-cctv',
    expires_at: new Date(Date.now() + 4 * 3600e3).toISOString() };
  if (url.searchParams.has('dry')) return json({ ok: true, dry: true, row, ai: a });
  try {
    await sb(`surf_checkins?source=eq.cctv&spot=eq.${encodeURIComponent(spot)}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}`, { method: 'DELETE' });
    await sb('surf_checkins', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
  } catch (e) { return json({ ok: false, reason: 'db', error: e.message }, 500); }
  return json({ ok: true, spot, size: row.size_label, cond: row.cond_label, crowd: row.crowd, rideable: row.rideable, confidence: a.confidence,
    message: `${spot} 등록 · ${row.size_label || '-'} ${row.cond_label || ''} · ${({ good: '탈만함', ok: '보통', bad: '별로' })[row.rideable]}` });
}

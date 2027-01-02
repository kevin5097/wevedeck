// /api/rides-invite — 라이딩 분석 비공개 베타 초대 코드.
//   GET                      → {ok, code?} 지금 브라우저가 입장 상태인지
//   POST {code}              → 맞으면 입장 쿠키(sp_ride, HttpOnly, 120일)를 준다
//   DELETE                   → 입장 쿠키 삭제
// 관리자(sp_admin 쿠키):
//   GET ?admin=1             → 코드 목록
//   POST {action:'create', note, n, max_uses} → 코드 n개(1~20) 발급
//   POST {action:'set', code, active}         → 켜기/끄기
import { randomInt } from 'node:crypto';
import { adminOk, sb, json } from './_admin.js';
import { normCode, rideCookie, clearRide, readRide } from './_ride.js';

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 헷갈리는 0·O·1·I·L 제외
const mk = () => Array.from({ length: 6 }, () => ALPHA[randomInt(ALPHA.length)]).join('');
// 같은 인스턴스 안에서 IP당 실패 10번/10분이면 잠시 막는다(무차별 대입 방지)
const fails = new Map();
const ipOf = (req) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
function blocked(ip) { const f = fails.get(ip); return !!f && f.n >= 10 && Date.now() - f.t < 600e3; }
function miss(ip) { const f = fails.get(ip); const now = Date.now(); fails.set(ip, f && now - f.t < 600e3 ? { n: f.n + 1, t: f.t } : { n: 1, t: now }); }
const sameSite = (req) => { try { return new URL(req.headers.get('origin')).host === (req.headers.get('x-forwarded-host') || req.headers.get('host') || new URL(req.url).host); } catch { return false; } };

export async function GET(req) {
  const u = new URL(req.url);
  if (u.searchParams.has('admin')) {
    if (!adminOk(req)) return json({ ok: false, reason: 'auth' }, 401);
    try { return json({ ok: true, rows: await sb('ride_invites?select=*&order=created_at.desc&limit=500') }); }
    catch (e) { return json({ ok: false, reason: e.code, error: e.message }, e.code === 'no_table' ? 200 : 500); }
  }
  // 관리자 쿠키(Path=/api)는 /rides/app에 실리지 않으므로 여기서는 입장 쿠키만 본다(리다이렉트 반복 방지)
  const code = readRide(req);
  return json({ ok: !!code, code });
}

export async function POST(req) {
  let b = {};
  try { b = await req.json(); } catch {}
  if (b.action) {
    if (!adminOk(req)) return json({ ok: false, reason: 'auth' }, 401);
    try {
      if (b.action === 'create') {
        const n = Math.min(20, Math.max(1, parseInt(b.n, 10) || 1));
        const note = typeof b.note === 'string' ? b.note.trim().slice(0, 120) : null;
        const max = parseInt(b.max_uses, 10) > 0 ? parseInt(b.max_uses, 10) : null;
        const custom = normCode(b.code);
        const rows = custom && n === 1 ? [{ code: custom, note, max_uses: max }] : Array.from({ length: n }, () => ({ code: mk(), note, max_uses: max }));
        return json({ ok: true, rows: await sb('ride_invites', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(rows) }) });
      }
      if (b.action === 'set') {
        const code = normCode(b.code);
        return json({ ok: true, rows: await sb(`ride_invites?code=eq.${code}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ active: !!b.active }) }) });
      }
      return json({ ok: false, reason: 'action' }, 400);
    } catch (e) { return json({ ok: false, reason: e.code, error: e.message }, 500); }
  }
  if (!sameSite(req)) return json({ ok: false, reason: 'origin' }, 403);
  const ip = ipOf(req);
  if (blocked(ip)) return json({ ok: false, reason: 'slow' }, 429);
  const code = normCode(b.code);
  if (code.length < 4) { miss(ip); return json({ ok: false, reason: 'invalid' }, 400); }
  let row;
  try { [row] = await sb(`ride_invites?code=eq.${code}&select=code,active,uses,max_uses`); }
  catch (e) { return json({ ok: false, reason: e.code === 'no_table' ? 'not_ready' : 'db' }, 503); }
  if (!row || !row.active || (row.max_uses && row.uses >= row.max_uses)) { miss(ip); return json({ ok: false, reason: row && row.active ? 'used_up' : 'invalid' }, 400); }
  try { await sb(`ride_invites?code=eq.${code}`, { method: 'PATCH', body: JSON.stringify({ uses: row.uses + 1, last_used_at: new Date().toISOString() }) }); } catch {}
  const r = json({ ok: true });
  r.headers.append('Set-Cookie', rideCookie(code));
  return r;
}

export function DELETE() {
  const r = json({ ok: true });
  r.headers.append('Set-Cookie', clearRide());
  return r;
}

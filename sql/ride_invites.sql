-- 라이딩 분석 비공개 베타 초대 코드 (2027.01~02 베타, 3월 무료 공개 예정)
-- 공개 키로는 읽을 수도 쓸 수도 없다(RLS 켜고 정책 없음). /api/rides-invite가 서버 키로만 다룬다.
create table if not exists ride_invites (
  code         text primary key,               -- 대문자·숫자, 하이픈 없이 저장
  note         text,                           -- 누구에게 줬는지 (예: 인스타 DM @아이디)
  active       boolean not null default true,  -- false면 입장 막힘(이미 들어온 사람도 다음 접속부터)
  uses         integer not null default 0,     -- 코드로 입장한 횟수
  max_uses     integer,                        -- 비우면 무제한
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
alter table ride_invites enable row level security;

-- 샌디에이고 페이스북 그룹 안내용 공용 코드 (게시글에 같이 적는 용도)
insert into ride_invites (code, note) values ('SDSURF', 'FB San Diego Surf Community 공용')
on conflict (code) do nothing;

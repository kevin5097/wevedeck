-- SWELLPRESS 방문 기록 테이블 (익명: IP·위치·이름 저장 안 함)
create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  path text not null check (char_length(path) <= 40),
  spot text check (char_length(spot) <= 40),
  source text check (char_length(source) <= 60),
  client_id text check (char_length(client_id) <= 20),
  is_new boolean default false,
  mobile boolean default false
);
create index if not exists page_views_created_at_idx on public.page_views (created_at desc);

alter table public.page_views enable row level security;

-- 누구나 기록 추가만 가능 (수정·삭제 불가)
drop policy if exists "page_views insert" on public.page_views;
create policy "page_views insert" on public.page_views
  for insert to anon, authenticated with check (true);

-- 관리자 페이지가 publishable 키로 읽는다 (익명 기록이라 공개 읽기 허용)
drop policy if exists "page_views read" on public.page_views;
create policy "page_views read" on public.page_views
  for select to anon, authenticated using (created_at > now() - interval '90 days');

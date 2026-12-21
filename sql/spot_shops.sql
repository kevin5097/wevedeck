-- SWELLPRESS · 해변별 '겨울 영업 확인 샵'
-- Supabase 대시보드 > SQL Editor에서 한 번 실행하세요.
create table if not exists public.spot_shops (
  spot        text primary key,                 -- spots.js의 해변 이름 (해변당 1곳)
  name        text not null,                    -- 샵 이름
  instagram   text,                             -- @ 없이 아이디
  phone       text,
  winter_open boolean not null default true,
  status      text not null default 'candidate' check (status in ('candidate','confirmed')),
  source      text,                             -- instagram | phone | dm | shop | visit
  source_url  text,
  checked_at  date,                             -- 영업을 확인한 날짜
  note        text,
  updated_at  timestamptz not null default now()
);

alter table public.spot_shops enable row level security;

-- 사이트(공개 키)는 '확인'된 샵만 읽을 수 있다. 쓰기는 /api/shops가 service_role 키로만 한다.
drop policy if exists "public read confirmed shops" on public.spot_shops;
create policy "public read confirmed shops" on public.spot_shops
  for select to anon, authenticated using (status = 'confirmed');

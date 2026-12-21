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

-- 후보 10곳 (2026-12-21 조사, 모두 '후보' = 사이트 비공개)
-- 근거는 한국관광공사 등록 정보의 '연중무휴'·'사계절' 표기라 올겨울 실제 영업은 인스타·전화로 확인 후 관리자 페이지에서 '확인'으로 바꾸세요.
insert into public.spot_shops (spot, name, instagram, phone, status, source_url, note) values
 ('인구',   '엉클서프양양',        null,            '0507-1468-5504', 'candidate', 'https://www.ktriptips.com/kor/leisure/3072234', '관광공사 정보: 09~21시 연중무휴(2026-04 갱신)'),
 ('기사문', '빅웨이브',            'bigwave_surf',  '0507-1311-3885', 'candidate', 'https://www.ktriptips.com/kor/leisure/3072009', '관광공사 정보: 09~19시 연중무휴(2026-04 갱신)'),
 ('설악(물치)', '서프호랑',        null,            null,             'candidate', 'https://www.myrealtrip.com/guides/110377',      '4계절 운영, 겨울 부츠·장갑 보유 안내'),
 ('금진',   '너울서프',            'neoulsurf',     '010-5066-6791',  'candidate', 'https://www.ktriptips.com/kor/leisure/3069527', '관광공사 정보: 상시 영업 연중무휴(2026-04 갱신)'),
 ('송정',   '서프홀릭 송정 본점',  null,            '051-701-4851',   'candidate', 'https://www.ktriptips.com/kor/leisure/3484039', '관광공사 정보: 08~20시 연중무휴, 후드·장갑·부츠 보유(2026-03 갱신)'),
 ('만리포', '레인보우서프',        'rain_bowsurf',  '0507-1342-3476', 'candidate', 'https://www.ktriptips.com/kor/leisure/3057111', '관광공사 정보: 08~20시 연중무휴(2026-04 갱신)'),
 ('이호테우', '이호서프',          null,            null,             'candidate', 'https://www.jeju.com/blog/activity-jeju-surfing-paddleboard', '겨울 영업 근거 없음 — 확인 필요')
on conflict (spot) do nothing;
-- 죽도·중문색달·월정리는 겨울 영업 근거가 있는 후보를 찾지 못해 비워 둠

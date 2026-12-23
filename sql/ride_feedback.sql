-- SWELLPRESS · 라이딩 분석 베타 테스트 의견
-- Supabase 대시보드 > SQL Editor에서 한 번 실행하세요. 실행하면 페이지에 '의견 보내기'가 나타납니다.
create table if not exists public.ride_feedback (
  id          uuid primary key default gen_random_uuid(),  -- 보낸 사람의 삭제 열쇠이기도 하다
  created_at  timestamptz not null default now(),
  lang        text not null default 'ko' check (lang in ('ko','en')),
  actual      int  not null check (actual between 0 and 300),   -- 직접 센 개수
  watch_count int  check (watch_count between 0 and 500),       -- 시계가 센 개수
  ours        int  not null check (ours between 0 and 500),     -- 우리가 찾은 개수
  device      text check (char_length(device) <= 60),
  note        text check (char_length(note) <= 1000),
  params      jsonb,                                            -- 검출 기준, 파일 형식, 기록 간격
  track       jsonb                                             -- 동의한 경우만. 날짜와 심박은 없다
);
create index if not exists ride_feedback_created on public.ride_feedback (created_at desc);

-- 정책을 만들지 않는다. 공개 키로는 읽지도 쓰지도 못하고, /api/ride-feedback만 service_role 키로 쓴다.
alter table public.ride_feedback enable row level security;
revoke all on public.ride_feedback from anon, authenticated;

-- 결과 보기:  select created_at, lang, device, actual, watch_count, ours, note, track is not null as has_track
--             from ride_feedback order by created_at desc;
-- 테스트가 끝나면 전부 지우기:  truncate public.ride_feedback;

-- 방문자(공개 키)는 일반·운영자 체크인만 넣을 수 있게 막는다.
-- 'auto'(자동 관측)·'cctv'(웹캠 추정)는 서버(service_role 키)만 넣을 수 있다. 공개 키로 넣는 유효시간도 최대 5시간으로 제한.
create or replace function public.guard_checkin_source() returns trigger
language plpgsql as $$
begin
  if coalesce(auth.role(), 'anon') in ('anon', 'authenticated') then
    if coalesce(new.source, 'user') not in ('user', 'operator') then
      raise exception 'CHECKIN_SOURCE_NOT_ALLOWED';
    end if;
    if new.expires_at is not null and new.expires_at > now() + interval '5 hours' then
      new.expires_at := now() + interval '4 hours';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_checkin_source on public.surf_checkins;
create trigger guard_checkin_source
  before insert or update on public.surf_checkins
  for each row execute function public.guard_checkin_source();

-- One-time testing-data reset authorized by the user, 2026-09-13.
-- Intentionally separate from migrations. Never run against real course history.
-- Preserve Auth, portal profiles and the subject directory.
begin;
lock table private.course_platform_revision in exclusive mode;
do $$ begin
  if exists(select 1 from private.course_platform_records) then
    raise exception 'New course history exists; refuse testing-data reset';
  end if;
  if (select count(*) from public.classes) <> 1
    or (select count(*) from public.payments) <> 2 then
    raise exception 'Legacy testing fixture changed; refuse reset';
  end if;
end $$;
truncate table public.classes, public.payments, public.billing_accounts cascade;
delete from public.notifications where event_key is not null;
commit;

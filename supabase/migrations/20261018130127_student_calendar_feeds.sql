-- Feed URLs are signed by the Edge Function. Only their revocable identifiers
-- live in the database; neither signing keys nor bearer URLs are stored here.
create table private.student_calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.student_calendar_feeds enable row level security;
revoke all on private.student_calendar_feeds from public, anon, authenticated;

create table private.lesson_calendar_versions (
  lesson_id uuid primary key references public.lessons(id) on delete cascade,
  revision integer not null default 0,
  modified_at timestamptz not null default now()
);
alter table private.lesson_calendar_versions enable row level security;
revoke all on private.lesson_calendar_versions from public, anon, authenticated;
insert into private.lesson_calendar_versions(lesson_id, modified_at)
select id, created_at from public.lessons;

create function private.track_lesson_calendar_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or
    row(new.title, new.starts_at, new.duration_minutes, new.status, new.class_id)
      is distinct from row(old.title, old.starts_at, old.duration_minutes, old.status, old.class_id) then
    insert into private.lesson_calendar_versions(lesson_id) values(new.id)
    on conflict(lesson_id) do update set
      revision = private.lesson_calendar_versions.revision + 1,
      modified_at = clock_timestamp();
  end if;
  return new;
end $$;
create trigger lesson_calendar_version after insert or update on public.lessons
for each row execute function private.track_lesson_calendar_version();

create function private.track_class_calendar_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update private.lesson_calendar_versions v set revision = v.revision + 1,
    modified_at = clock_timestamp()
  from public.lessons l where l.id = v.lesson_id and l.class_id = new.id;
  return new;
end $$;
create trigger class_calendar_version after update of name on public.classes
for each row when (old.name is distinct from new.name)
execute function private.track_class_calendar_version();
revoke all on function private.track_lesson_calendar_version(), private.track_class_calendar_version()
from public, anon, authenticated;

-- The service obtains p_student from verified Auth, never from the request body.
create function public.manage_student_calendar_feed(p_student uuid, p_action text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare feed uuid;
begin
  perform 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = p_student and p.role = 'student' and p.status = 'active'
      and (u.banned_until is null or u.banned_until <= now()) for update of p;
  if not found then raise exception 'student_required'; end if;
  if p_action is null or p_action not in ('status', 'enable', 'revoke') then
    raise exception 'invalid_action';
  end if;
  if p_action <> 'status' and exists(select 1 from auth.users
    where id = p_student and raw_app_meta_data->>'lighthouse_audit' = 'true') then
    raise exception 'audit_read_only';
  end if;
  if p_action = 'revoke' then
    delete from private.student_calendar_feeds where student_id = p_student;
    return null;
  end if;
  if p_action = 'enable' then
    insert into private.student_calendar_feeds(student_id) values(p_student)
      on conflict(student_id) do nothing;
  end if;
  select id into feed from private.student_calendar_feeds where student_id = p_student;
  return feed;
end $$;

-- One complete, student-scoped snapshot. Eligibility mirrors participates() and
-- portalLessons(): dated enrollment, pauses, or retained attendance history.
-- Do not export finance, attendance marks, other people, or meeting credentials.
create function public.read_student_calendar_feed(p_feed uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare student uuid; result jsonb;
begin
  select f.student_id into student from private.student_calendar_feeds f
  join public.profiles p on p.id = f.student_id
  join auth.users u on u.id = p.id
  where f.id = p_feed and p.role = 'student' and p.status = 'active'
    and (u.banned_until is null or u.banned_until <= now());
  if student is null then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'title', l.title, 'class_name', c.name,
    'starts_at', l.starts_at, 'duration_minutes', l.duration_minutes,
    'revision', v.revision, 'modified_at', v.modified_at
  ) order by l.starts_at, l.id), '[]'::jsonb) into result
  from private.course_platform_records s
  join public.lessons l on l.id = private.course_platform_uuid(s.id)
  join public.classes c on c.id = l.class_id and c.course_platform_id = s.course_id
  join private.lesson_calendar_versions v on v.lesson_id = l.id
  where s.kind = 'sessions' and s.data->>'status' <> 'cancelled' and l.status <> 'cancelled'
  and (
    jsonb_typeof(s.data->'attendance'->(student::text)) = 'object'
    or exists (
      select 1 from private.course_platform_records e
      where e.kind = 'enrollments' and e.student_id = student and e.course_id = s.course_id
      and e.data->>'from' <= s.data->>'date'
      and (e.data->>'until' is null or s.data->>'date' < e.data->>'until')
      and not exists (
        select 1 from jsonb_array_elements(coalesce(e.data->'pauses', '[]'::jsonb)) pause
        where pause->>'from' <= s.data->>'date'
          and (pause->>'until' is null or s.data->>'date' < pause->>'until')
      )
    )
  );
  return result;
end $$;
revoke all on function public.manage_student_calendar_feed(uuid, text), public.read_student_calendar_feed(uuid)
from public, anon, authenticated;
grant execute on function public.manage_student_calendar_feed(uuid, text), public.read_student_calendar_feed(uuid)
to service_role;

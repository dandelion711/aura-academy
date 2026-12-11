-- Extend personal calendar feeds to active teachers alongside students.
-- Existing student feed identifiers, HMAC signatures, and event revisions stay intact.
-- Teachers receive their own assigned non-cancelled lessons from published cohorts.

create or replace function public.manage_student_calendar_feed(p_student uuid, p_action text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare feed uuid;
begin
  perform 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = p_student and p.role in ('student', 'teacher') and p.status = 'active'
      and (u.banned_until is null or u.banned_until <= now()) for update of p;
  if not found then raise exception 'calendar_access_denied'; end if;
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

-- One complete, owner-scoped snapshot.
-- Students: dated enrollment, pauses, or retained attendance history (mirrors participates()/portalLessons()).
-- Teachers: assigned non-cancelled lessons in non-draft cohorts (mirrors filterCourseState()).
-- Do not export finance, attendance marks, other people, or meeting credentials.
create or replace function public.read_student_calendar_feed(p_feed uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare owner_id uuid; owner_role text; result jsonb;
begin
  select f.student_id, p.role::text into owner_id, owner_role
  from private.student_calendar_feeds f
  join public.profiles p on p.id = f.student_id
  join auth.users u on u.id = p.id
  where f.id = p_feed and p.role in ('student', 'teacher') and p.status = 'active'
    and (u.banned_until is null or u.banned_until <= now());
  if owner_id is null then return null; end if;

  if owner_role = 'teacher' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'title', l.title, 'class_name', c.name,
      'starts_at', l.starts_at, 'duration_minutes', l.duration_minutes,
      'revision', v.revision, 'modified_at', v.modified_at
    ) order by l.starts_at, l.id), '[]'::jsonb) into result
    from private.course_platform_records s
    join public.lessons l on l.id = private.course_platform_uuid(s.id)
    join public.classes c on c.id = l.class_id and c.course_platform_id = s.course_id
    join private.lesson_calendar_versions v on v.lesson_id = l.id
    where s.kind = 'sessions'
      and s.data->>'status' <> 'cancelled'
      and l.status <> 'cancelled'
      and c.status <> 'draft'
      and s.data->'teachers' ? owner_id::text;
    return result;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'title', l.title, 'class_name', c.name,
    'starts_at', l.starts_at, 'duration_minutes', l.duration_minutes,
    'revision', v.revision, 'modified_at', v.modified_at
  ) order by l.starts_at, l.id), '[]'::jsonb) into result
  from private.course_platform_records s
  join public.lessons l on l.id = private.course_platform_uuid(s.id)
  join public.classes c on c.id = l.class_id and c.course_platform_id = s.course_id
  join private.lesson_calendar_versions v on v.lesson_id = l.id
  where s.kind = 'sessions'
    and s.data->>'status' <> 'cancelled'
    and l.status <> 'cancelled'
    and c.status <> 'draft'
    and (
      jsonb_typeof(s.data->'attendance'->(owner_id::text)) = 'object'
      or exists (
        select 1 from private.course_platform_records e
        where e.kind = 'enrollments' and e.student_id = owner_id and e.course_id = s.course_id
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

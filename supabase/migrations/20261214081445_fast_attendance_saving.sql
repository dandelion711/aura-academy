-- Fast attendance saving:
-- 1. Partial indexes for O(1) single-lesson earnings and student-scoped payment events.
-- 2. Scoped read RPC (course_platform_attendance_context) with live actor/session/audit-account checks.
-- 3. Surgical atomic commit RPC (course_platform_commit_attendance) that updates only affected records
--    and projects only the target lesson status and marked attendance rows.
-- 4. Set-based private.sync_course_projection with IS DISTINCT FROM guards so full course commits
--    also avoid rewriting untouched rows and re-firing triggers across the whole school.

create index if not exists course_platform_earnings_session_idx
  on private.course_platform_records ((data->>'sessionId'))
  where kind = 'earnings';

create or replace function private.course_event_student_ids(p_data jsonb) returns uuid[]
language sql immutable strict set search_path = '' as $$
  select coalesce(array_agg(distinct (leg->>'studentId')::uuid), '{}'::uuid[])
  from jsonb_array_elements(coalesce(p_data->'legs', '[]'::jsonb)) leg
  where leg->>'studentId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;
revoke all on function private.course_event_student_ids(jsonb) from public, anon, authenticated;

create index if not exists course_platform_events_students_idx
  on private.course_platform_records
  using gin (private.course_event_student_ids(data))
  where kind = 'events';

create or replace function public.course_platform_attendance_context(
  p_actor uuid,
  p_session_id uuid,
  p_lesson_id text,
  p_course_id text,
  p_student_ids uuid[],
  p_command_ids text[]
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
  v_status text;
  v_banned_until timestamptz;
  v_audit_flag text;
  v_revision bigint;
  v_closed_through date;
  v_audit jsonb;
  v_session jsonb;
  v_actual_course_id text;
  v_session_date text;
  v_requested_students uuid[];
  v_participating uuid[];
  v_completing boolean;
  v_wallet_students uuid[];
  v_has_share_rate boolean;
  v_has_package_term boolean;
  v_obligations jsonb;
  v_events jsonb;
  v_related_course_ids text[];
  v_related_session_ids text[];
  v_courses jsonb;
  v_plans jsonb;
  v_sessions jsonb;
  v_enrollments jsonb;
  v_terms jsonb;
  v_rates jsonb;
  v_earnings jsonb;
begin
  select p.role, p.status, u.banned_until, u.raw_app_meta_data->>'lighthouse_audit'
  into v_role, v_status, v_banned_until, v_audit_flag
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.id = p_actor;

  if not found then
    return jsonb_build_object('error', 'An active portal account is required', 'status', 403);
  end if;
  if v_banned_until is not null and v_banned_until > now() then
    return jsonb_build_object('error', 'Sign in to continue', 'status', 401);
  end if;
  if p_session_id is not null and not exists (
    select 1 from auth.sessions s
    where s.id = p_session_id
      and s.user_id = p_actor
      and (s.not_after is null or s.not_after > now())
  ) then
    return jsonb_build_object('error', 'Sign in to continue', 'status', 401);
  end if;
  if v_status <> 'active' then
    return jsonb_build_object('error', 'An active portal account is required', 'status', 403);
  end if;
  if coalesce(v_audit_flag, '') = 'true' then
    return jsonb_build_object('error', 'Audit accounts are read-only', 'status', 403);
  end if;
  if v_role not in ('admin', 'teacher') then
    return jsonb_build_object('error', 'Administrator access required', 'status', 403);
  end if;

  select revision, closed_through
  into v_revision, v_closed_through
  from private.course_platform_revision
  for share;

  select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
  into v_audit
  from private.course_platform_records
  where kind = 'audit' and id = any(coalesce(p_command_ids, '{}'::text[]));

  select data into v_session
  from private.course_platform_records
  where kind = 'sessions' and id = p_lesson_id;

  if v_session is null then
    return jsonb_build_object(
      'actor', jsonb_build_object('id', p_actor, 'role', v_role, 'status', v_status),
      'state', jsonb_build_object(
        'revision', v_revision,
        'closedThrough', v_closed_through,
        'courses', '[]'::jsonb,
        'plans', '[]'::jsonb,
        'sessions', '[]'::jsonb,
        'enrollments', '[]'::jsonb,
        'terms', '[]'::jsonb,
        'obligations', '[]'::jsonb,
        'events', '[]'::jsonb,
        'rates', '[]'::jsonb,
        'earnings', '[]'::jsonb,
        'resources', '[]'::jsonb,
        'drafts', '[]'::jsonb,
        'audit', v_audit,
        'outbox', '[]'::jsonb
      )
    );
  end if;

  v_actual_course_id := coalesce(nullif(p_course_id, ''), v_session->>'courseId');
  v_session_date := v_session->>'date';
  v_requested_students := coalesce(p_student_ids, '{}'::uuid[]);

  select coalesce(array_agg(distinct student_id), '{}'::uuid[])
  into v_participating
  from private.course_platform_records
  where course_id = v_actual_course_id
    and kind = 'enrollments'
    and student_id is not null
    and data->>'from' <= v_session_date
    and (data->>'until' is null or v_session_date < data->>'until')
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(data->'pauses', '[]'::jsonb)) p
      where v_session_date >= p->>'from'
        and (p->>'until' is null or v_session_date < p->>'until')
    );

  v_completing :=
    v_session->>'status' = 'planned'
    and coalesce(array_length(v_participating, 1), 0) > 0
    and not exists (
      select 1
      from unnest(v_participating) sid
      where not (coalesce(v_session->'attendance', '{}'::jsonb) ? sid::text)
        and not (sid = any(v_requested_students))
    );

  if v_completing then
    select coalesce(array_agg(distinct sid), '{}'::uuid[])
    into v_wallet_students
    from unnest(v_requested_students || v_participating) sid;
  else
    select coalesce(array_agg(distinct sid), '{}'::uuid[])
    into v_wallet_students
    from unnest(v_requested_students) sid;
  end if;

  select exists (
    select 1 from private.course_platform_records
    where course_id = v_actual_course_id and kind = 'rates' and data->>'basis' = 'share'
  ) into v_has_share_rate;

  select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
  into v_obligations
  from (
    select distinct on (id) id, data
    from private.course_platform_records
    where kind = 'obligations'
      and (
        student_id = any(v_wallet_students)
        or (v_has_share_rate and course_id = v_actual_course_id and data->'sessionIds' ? p_lesson_id)
      )
    order by id
  ) o;

  select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
  into v_events
  from private.course_platform_records
  where kind = 'events'
    and private.course_event_student_ids(data) && v_wallet_students;

  select coalesce(array_agg(distinct cid), '{}'::text[])
  into v_related_course_ids
  from (
    select v_actual_course_id as cid
    union all
    select v_session->>'courseId'
    union all
    select o->>'courseId' from jsonb_array_elements(v_obligations) o
    union all
    select leg->>'courseId'
    from jsonb_array_elements(v_events) ev,
         jsonb_array_elements(coalesce(ev->'legs', '[]'::jsonb)) leg
  ) cids
  where cid is not null and cid <> '';

  select exists (
    select 1 from private.course_platform_records
    where course_id = v_actual_course_id
      and kind = 'terms'
      and data->>'basis' = 'package'
      and not coalesce((data->>'retired')::boolean, false)
  ) into v_has_package_term;

  select coalesce(array_agg(distinct sid), '{}'::text[])
  into v_related_session_ids
  from (
    select p_lesson_id as sid
    union all
    select sess_id
    from jsonb_array_elements(v_obligations) o,
         jsonb_array_elements_text(coalesce(o->'sessionIds', '[]'::jsonb)) sess_id
  ) sids
  where sid is not null and sid <> '';

  select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
  into v_courses
  from private.course_platform_records
  where kind = 'courses' and id = any(v_related_course_ids);

  select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
  into v_plans
  from private.course_platform_records
  where kind = 'plans' and course_id = any(v_related_course_ids);

  if v_has_package_term and exists (
    select 1
    from unnest(v_participating) pid
    where not exists (
      select 1 from jsonb_array_elements(v_obligations) o
      where not coalesce((o->>'retired')::boolean, false)
        and o->>'studentId' = pid::text
        and o->'sessionIds' ? p_lesson_id
    )
  ) then
    select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
    into v_sessions
    from (
      select distinct on (id) id, data
      from private.course_platform_records
      where kind = 'sessions'
        and (id = any(v_related_session_ids) or course_id = v_actual_course_id)
      order by id
    ) s;
  else
    select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
    into v_sessions
    from private.course_platform_records
    where kind = 'sessions' and id = any(v_related_session_ids);
  end if;

  select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
  into v_enrollments
  from (
    select distinct on (id) id, data
    from private.course_platform_records
    where kind = 'enrollments'
      and (course_id = v_actual_course_id or student_id = any(v_wallet_students))
    order by id
  ) e;

  select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
  into v_terms
  from private.course_platform_records
  where course_id = v_actual_course_id and kind = 'terms';

  select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
  into v_rates
  from private.course_platform_records
  where course_id = v_actual_course_id and kind = 'rates';

  select coalesce(jsonb_agg(data order by id), '[]'::jsonb)
  into v_earnings
  from private.course_platform_records
  where kind = 'earnings' and data->>'sessionId' = p_lesson_id;

  return jsonb_build_object(
    'actor', jsonb_build_object('id', p_actor, 'role', v_role, 'status', v_status),
    'state', jsonb_build_object(
      'revision', v_revision,
      'closedThrough', v_closed_through,
      'courses', v_courses,
      'plans', v_plans,
      'sessions', v_sessions,
      'enrollments', v_enrollments,
      'terms', v_terms,
      'obligations', v_obligations,
      'events', v_events,
      'rates', v_rates,
      'earnings', v_earnings,
      'resources', '[]'::jsonb,
      'drafts', '[]'::jsonb,
      'audit', v_audit,
      'outbox', '[]'::jsonb
    )
  );
end $$;
revoke all on function public.course_platform_attendance_context(uuid, uuid, text, text, uuid[], text[]) from public, anon, authenticated;
grant execute on function public.course_platform_attendance_context(uuid, uuid, text, text, uuid[], text[]) to service_role;

create or replace function public.course_platform_commit_attendance(
  p_actor uuid,
  p_session_id uuid,
  p_expected bigint,
  p_next_revision bigint,
  p_lesson jsonb,
  p_obligations jsonb,
  p_earnings jsonb,
  p_audit jsonb
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
  v_status text;
  v_banned_until timestamptz;
  v_audit_flag text;
  v_current_revision bigint;
  v_old_lesson jsonb;
  v_lesson_id text;
  v_course_id text;
  v_previous_flag text;
  v_lid uuid;
  v_projected_status public.lesson_status;
begin
  select revision into v_current_revision
  from private.course_platform_revision
  for update;

  select p.role, p.status, u.banned_until, u.raw_app_meta_data->>'lighthouse_audit'
  into v_role, v_status, v_banned_until, v_audit_flag
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.id = p_actor;

  if not found or (v_banned_until is not null and v_banned_until > now()) then
    raise exception 'Sign in to continue' using errcode = '42501';
  end if;
  if p_session_id is not null and not exists (
    select 1 from auth.sessions s
    where s.id = p_session_id
      and s.user_id = p_actor
      and (s.not_after is null or s.not_after > now())
  ) then
    raise exception 'Sign in to continue' using errcode = '42501';
  end if;
  if coalesce(v_audit_flag, '') = 'true' then
    raise exception 'Audit accounts are read-only' using errcode = '42501';
  end if;
  if v_status <> 'active' or v_role not in ('admin', 'teacher') then
    raise exception 'Active administrator access required for this action' using errcode = '42501';
  end if;

  if jsonb_typeof(p_lesson) <> 'object'
     or jsonb_typeof(p_obligations) <> 'array'
     or jsonb_typeof(p_earnings) <> 'array'
     or jsonb_typeof(p_audit) <> 'array' then
    raise exception 'Invalid attendance commit payload';
  end if;

  if jsonb_array_length(p_audit) < 1 or jsonb_array_length(p_audit) > 250 then
    raise exception 'Submit 1–250 operations';
  end if;

  v_lesson_id := p_lesson->>'id';
  v_course_id := p_lesson->>'courseId';

  if exists (
    select 1 from jsonb_array_elements(p_audit) a
    group by a->>'id'
    having count(*) > 1
  ) then
    raise exception 'Duplicate record identity';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_audit) a
    where a->>'actor' is distinct from p_actor::text
       or a->'command'->>'type' is distinct from 'session.attendance'
       or a->'command'->'data'->>'id' is distinct from v_lesson_id
       or a->'command'->>'courseId' is distinct from v_course_id
  ) then
    raise exception 'Active administrator access required for this action' using errcode = '42501';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_audit) a
    join private.course_platform_records r on r.kind = 'audit' and r.id = a->>'id'
  ) then
    raise exception 'Settled financial and audit events are immutable';
  end if;

  if v_role = 'teacher' and exists (
    select 1 from jsonb_array_elements(p_audit) a
    where not coalesce(private.teacher_cohort_command_allowed(p_actor, a->'command', p_audit), false)
  ) then
    raise exception 'Active administrator access required for this action' using errcode = '42501';
  end if;

  if v_current_revision <> p_expected then
    raise exception 'The course or financial data changed. Refresh the preview; your draft is retained';
  end if;
  if p_next_revision <> v_current_revision + 1 then
    raise exception 'Invalid command revision';
  end if;

  select data into v_old_lesson
  from private.course_platform_records
  where kind = 'sessions' and id = v_lesson_id;

  if v_old_lesson is null then
    raise exception 'The selected record no longer exists';
  end if;
  if v_old_lesson->>'status' = 'cancelled' then
    raise exception 'Restore the cancelled lesson before recording attendance';
  end if;
  if (v_old_lesson - array['attendance', 'attendancePayFactor', 'status'])
     is distinct from (p_lesson - array['attendance', 'attendancePayFactor', 'status']) then
    raise exception 'Attendance commit cannot modify lesson metadata';
  end if;
  if p_lesson->>'status' not in (v_old_lesson->>'status', 'delivered') then
    raise exception 'Invalid lesson status transition';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_earnings) e
    where e->>'sessionId' is distinct from v_lesson_id
  ) then
    raise exception 'Attendance commit cannot modify unrelated earnings';
  end if;

  update private.course_platform_records
  set data = p_lesson
  where kind = 'sessions'
    and id = v_lesson_id
    and data is distinct from p_lesson;

  if jsonb_array_length(p_obligations) > 0 then
    if exists (
      select 1 from jsonb_array_elements(p_obligations) d
      group by d->>'id'
      having count(*) > 1
    ) then
      raise exception 'Duplicate record identity';
    end if;
    insert into private.course_platform_records(kind, id, course_id, student_id, teacher_id, data)
    select
      'obligations',
      d->>'id',
      d->>'courseId',
      nullif(d->>'studentId', '')::uuid,
      nullif(d->>'teacherId', '')::uuid,
      d
    from jsonb_array_elements(p_obligations) d
    on conflict (kind, id) do update
      set course_id = excluded.course_id,
          student_id = excluded.student_id,
          teacher_id = excluded.teacher_id,
          data = excluded.data
      where private.course_platform_records.data is distinct from excluded.data;
  end if;

  if jsonb_array_length(p_earnings) > 0 then
    if exists (
      select 1 from jsonb_array_elements(p_earnings) d
      group by d->>'id'
      having count(*) > 1
    ) then
      raise exception 'Duplicate record identity';
    end if;
    insert into private.course_platform_records(kind, id, course_id, student_id, teacher_id, data)
    select
      'earnings',
      d->>'id',
      d->>'courseId',
      nullif(d->>'studentId', '')::uuid,
      nullif(d->>'teacherId', '')::uuid,
      d
    from jsonb_array_elements(p_earnings) d
    on conflict (kind, id) do update
      set course_id = excluded.course_id,
          student_id = excluded.student_id,
          teacher_id = excluded.teacher_id,
          data = excluded.data
      where private.course_platform_records.data is distinct from excluded.data;
  end if;

  insert into private.course_platform_records(kind, id, course_id, student_id, teacher_id, data)
  select
    'audit',
    a->>'id',
    a->'command'->>'courseId',
    null,
    null,
    a
  from jsonb_array_elements(p_audit) a;

  update private.course_platform_revision
  set revision = p_next_revision
  where singleton;

  v_previous_flag := current_setting('aura.course_projection', true);
  perform set_config('aura.course_projection', 'on', true);

  v_lid := private.course_platform_uuid(v_lesson_id);
  v_projected_status := (
    case p_lesson->>'status'
      when 'delivered' then 'completed'
      when 'cancelled' then 'cancelled'
      else 'scheduled'
    end
  )::public.lesson_status;

  update public.lessons
  set status = v_projected_status
  where id = v_lid
    and status is distinct from v_projected_status;

  insert into public.attendance(lesson_id, student_id, status, marked_by)
  select distinct on ((a->'command'->'data'->>'studentId')::uuid)
    v_lid,
    (a->'command'->'data'->>'studentId')::uuid,
    (p_lesson->'attendance'->(a->'command'->'data'->>'studentId')->>'status')::public.attendance_status,
    p_actor
  from jsonb_array_elements(p_audit) a
  where p_lesson->'attendance' ? (a->'command'->'data'->>'studentId')
  on conflict (lesson_id, student_id) do update
    set status = excluded.status,
        marked_by = excluded.marked_by,
        marked_at = now()
    where public.attendance.status is distinct from excluded.status;

  perform set_config('aura.course_projection', coalesce(v_previous_flag, ''), true);
  return p_next_revision;
end $$;
revoke all on function public.course_platform_commit_attendance(uuid, uuid, bigint, bigint, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.course_platform_commit_attendance(uuid, uuid, bigint, bigint, jsonb, jsonb, jsonb, jsonb) to service_role;

-- Replace row-by-row PL/pgSQL loops in private.sync_course_projection with set-based SQL
-- and IS DISTINCT FROM guards so full course commits skip untouched rows and triggers.
create or replace function private.sync_course_projection(p_state jsonb, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  previous_flag text;
begin
  previous_flag := current_setting('aura.course_projection', true);
  perform set_config('aura.course_projection', 'on', true);

  if exists (
    select 1
    from jsonb_array_elements(p_state->'courses') c
    where c ? 'languageCode'
      and not exists (
        select 1 from private.certificate_languages cl where cl.code = c->>'languageCode'
      )
  ) then
    raise exception 'Choose a course language from the language list';
  end if;

  insert into public.classes(
    id, course_platform_id, name, language, level, color,
    starts_on, ends_on, regular_ends_on, status, timezone, is_active, learning_features
  )
  select
    cid,
    c->>'id',
    c->>'name',
    coalesce(
      (select cl.name from private.certificate_languages cl where cl.code = c->>'languageCode'),
      (select existing.language from public.classes existing where existing.id = cid),
      'English'
    ),
    coalesce(c->>'level', ''),
    coalesce(c->>'color', '#6366f1'),
    (c->>'start')::date,
    (c->>'end')::date,
    (c->>'end')::date,
    (c->>'status')::public.cohort_status,
    c->>'timezone',
    c->>'status' = 'active',
    coalesce(c->'learningFeatures', '{"classwork":true,"homework":true,"attendance":true,"exams":true}'::jsonb)
  from (
    select distinct on (c->>'id')
      private.course_platform_uuid(c->>'id') as cid,
      c
    from jsonb_array_elements(p_state->'courses') c
    order by c->>'id'
  ) src
  on conflict (id) do update set
    name = excluded.name,
    language = excluded.language,
    level = excluded.level,
    color = excluded.color,
    starts_on = excluded.starts_on,
    ends_on = excluded.ends_on,
    regular_ends_on = excluded.regular_ends_on,
    status = excluded.status,
    timezone = excluded.timezone,
    is_active = excluded.is_active,
    learning_features = excluded.learning_features
  where (
    public.classes.name,
    public.classes.language,
    public.classes.level,
    public.classes.color,
    public.classes.starts_on,
    public.classes.ends_on,
    public.classes.regular_ends_on,
    public.classes.status,
    public.classes.timezone,
    public.classes.is_active,
    public.classes.learning_features
  ) is distinct from (
    excluded.name,
    excluded.language,
    excluded.level,
    excluded.color,
    excluded.starts_on,
    excluded.ends_on,
    excluded.regular_ends_on,
    excluded.status,
    excluded.timezone,
    excluded.is_active,
    excluded.learning_features
  );

  insert into public.subjects(name)
  select distinct on (lower(sub->>'name')) sub->>'name'
  from jsonb_array_elements(p_state->'courses') c,
       jsonb_array_elements(c->'subjects') sub
  where not exists (
    select 1 from public.subjects s where lower(s.name) = lower(sub->>'name')
  )
  order by lower(sub->>'name');

  insert into public.class_subjects(id, class_id, subject_id)
  select distinct on (csid)
    csid,
    cid,
    s.id
  from (
    select
      private.course_platform_uuid((c->>'id') || '/' || (sub->>'id')) as csid,
      private.course_platform_uuid(c->>'id') as cid,
      lower(sub->>'name') as lower_name
    from jsonb_array_elements(p_state->'courses') c,
         jsonb_array_elements(c->'subjects') sub
  ) src
  join lateral (
    select s.id from public.subjects s where lower(s.name) = src.lower_name limit 1
  ) s on true
  order by csid
  on conflict (id) do update set
    subject_id = excluded.subject_id
  where public.class_subjects.subject_id is distinct from excluded.subject_id;

  insert into public.class_enrollments(class_id, student_id, enrolled_at, status, left_at)
  select
    private.course_platform_uuid(value->>'courseId'),
    (value->>'studentId')::uuid,
    min((value->>'from')::date),
    'active',
    case when bool_or(value->>'until' is null) then null else max((value->>'until')::date) end
  from jsonb_array_elements(p_state->'enrollments')
  group by value->>'courseId', value->>'studentId'
  on conflict (class_id, student_id) do update set
    enrolled_at = excluded.enrolled_at,
    left_at = excluded.left_at
  where (public.class_enrollments.enrolled_at, public.class_enrollments.left_at)
        is distinct from (excluded.enrolled_at, excluded.left_at);

  insert into public.lessons(id, class_id, class_subject_id, title, starts_at, duration_minutes, status)
  select distinct on (lid)
    lid,
    cid,
    csid,
    coalesce(s.name, 'Lesson'),
    (l->>'startsAt')::timestamptz,
    (l->>'minutes')::integer,
    (case l->>'status'
      when 'delivered' then 'completed'
      when 'cancelled' then 'cancelled'
      else 'scheduled'
    end)::public.lesson_status
  from (
    select
      private.course_platform_uuid(l->>'id') as lid,
      private.course_platform_uuid(l->>'courseId') as cid,
      private.course_platform_uuid((l->>'courseId') || '/' || (l->>'subjectId')) as csid,
      l
    from jsonb_array_elements(p_state->'sessions') l
  ) src
  left join public.class_subjects cs on cs.id = src.csid
  left join public.subjects s on s.id = cs.subject_id
  order by lid
  on conflict (id) do update set
    class_subject_id = excluded.class_subject_id,
    title = excluded.title,
    starts_at = excluded.starts_at,
    duration_minutes = excluded.duration_minutes,
    status = excluded.status
  where (
    public.lessons.class_subject_id,
    public.lessons.title,
    public.lessons.starts_at,
    public.lessons.duration_minutes,
    public.lessons.status
  ) is distinct from (
    excluded.class_subject_id,
    excluded.title,
    excluded.starts_at,
    excluded.duration_minutes,
    excluded.status
  );

  insert into public.class_teachers(class_id, teacher_id)
  select distinct
    private.course_platform_uuid(l->>'courseId'),
    tid.value::uuid
  from jsonb_array_elements(p_state->'sessions') l,
       jsonb_array_elements_text(l->'teachers') as tid(value)
  on conflict (class_id, teacher_id) do nothing;

  insert into public.teaching_assignments(id, class_subject_id, teacher_id, starts_on, ends_on, hourly_rate, currency)
  select
    private.course_platform_uuid((l->>'courseId') || '/' || (l->>'subjectId') || '/' || tid.value),
    private.course_platform_uuid((l->>'courseId') || '/' || (l->>'subjectId')),
    tid.value::uuid,
    min((l->>'date')::date),
    max((l->>'date')::date),
    0,
    'USD'
  from jsonb_array_elements(p_state->'sessions') l,
       jsonb_array_elements_text(l->'teachers') as tid(value)
  group by l->>'courseId', l->>'subjectId', tid.value
  on conflict (id) do update set
    starts_on = least(public.teaching_assignments.starts_on, excluded.starts_on),
    ends_on = greatest(public.teaching_assignments.ends_on, excluded.ends_on)
  where public.teaching_assignments.starts_on > excluded.starts_on
     or public.teaching_assignments.ends_on < excluded.ends_on;

  insert into public.lesson_teachers(lesson_id, teacher_id, teaching_assignment_id, rate_snapshot, currency)
  select distinct
    private.course_platform_uuid(l->>'id'),
    tid.value::uuid,
    private.course_platform_uuid((l->>'courseId') || '/' || (l->>'subjectId') || '/' || tid.value),
    0,
    'USD'
  from jsonb_array_elements(p_state->'sessions') l,
       jsonb_array_elements_text(l->'teachers') as tid(value)
  on conflict (lesson_id, teacher_id) do nothing;

  insert into public.lesson_homework(lesson_id, student_id)
  select distinct
    private.course_platform_uuid(l->>'id') as lid,
    (e->>'studentId')::uuid as sid
  from jsonb_array_elements(p_state->'sessions') l
  join jsonb_array_elements(p_state->'enrollments') e
    on e->>'courseId' = l->>'courseId'
   and l->>'date' >= e->>'from'
   and (e->>'until' is null or l->>'date' < e->>'until')
   and not exists (
     select 1 from jsonb_array_elements(coalesce(e->'pauses', '[]'::jsonb)) p
     where l->>'date' >= p->>'from'
       and (p->>'until' is null or l->>'date' < p->>'until')
   )
  where not exists (
    select 1 from public.lesson_homework h
    where h.lesson_id = private.course_platform_uuid(l->>'id')
      and h.student_id = (e->>'studentId')::uuid
  )
  on conflict (lesson_id, student_id) do nothing;

  insert into public.attendance(lesson_id, student_id, status, marked_by)
  select distinct on (private.course_platform_uuid(l->>'id'), a.key::uuid)
    private.course_platform_uuid(l->>'id'),
    a.key::uuid,
    (a.value->>'status')::public.attendance_status,
    p_actor
  from jsonb_array_elements(p_state->'sessions') l,
       jsonb_each(coalesce(l->'attendance', '{}'::jsonb)) a
  order by private.course_platform_uuid(l->>'id'), a.key::uuid
  on conflict (lesson_id, student_id) do update set
    status = excluded.status,
    marked_by = excluded.marked_by,
    marked_at = now()
  where public.attendance.status is distinct from excluded.status;

  perform set_config('aura.course_projection', coalesce(previous_flag, ''), true);
end $$;
revoke all on function private.sync_course_projection(jsonb, uuid) from public, anon, authenticated;

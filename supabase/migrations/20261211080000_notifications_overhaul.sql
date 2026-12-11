-- Notifications overhaul:
-- - Expand notification kinds to 10 (adding exam, certificate, schedule, attendance, earnings).
-- - Fix cohort enrollment end-date visibility (left_at is null or left_at > now()).
-- - Add structured target metadata for localized EN/RU/ZH rendering.
-- - Stop alerting on not_assigned homework, honor learning_features.homework, and resolve homework notices on lesson cancellation.
-- - Add unlocked exam result notices and certificate issuance notices (never on revocation).
-- - Add teacher unmarked past-lesson attendance daily digests.
-- - Add service-only sync_course_platform_notifications RPC for managed cohorts.
-- - Guard idle web-push delivery cron, include kind in claimed jobs, allow admin test push,
--   extend notification_health with passive push metrics, and prune old read/resolved notices.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in (
    'announcement',
    'monthly_report',
    'homework',
    'payment',
    'teacher_evaluation',
    'exam',
    'certificate',
    'schedule',
    'attendance',
    'earnings'
  ));

-- Students in fixed-end-date cohorts remain active members until left_at passes.
create or replace function private.is_student_in_class(target_class_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.class_enrollments membership
    join public.classes class_record on class_record.id = membership.class_id
    where membership.class_id = target_class_id
      and membership.student_id = (select auth.uid())
      and membership.status = 'active'
      and (membership.left_at is null or membership.left_at > now())
      and class_record.status = 'active'
  )
$$;

create or replace function private.notify_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.notifications set resolved_at = now(), body = 'This announcement is no longer available.'
    where kind = 'announcement' and target->>'announcement' = old.id::text;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if new.audience is distinct from old.audience or new.class_id is distinct from old.class_id
      or new.class_subject_id is distinct from old.class_subject_id then
      raise exception 'Publish a new announcement to change its audience';
    end if;
    update public.notifications
    set title = new.title,
        target = target || jsonb_build_object('author_name', new.author_name)
    where kind = 'announcement' and target->>'announcement' = new.id::text;
    return new;
  end if;
  insert into public.notifications(recipient_id, kind, event_key, title, body, target)
  select
    p.id,
    'announcement',
    'announcement:' || new.id,
    new.title,
    'New announcement from ' || new.author_name,
    jsonb_build_object('view', 'announcements', 'announcement', new.id, 'author_name', new.author_name)
  from public.profiles p
  where p.status = 'active' and p.id is distinct from new.author_id and (
    (new.audience = 'staff' and p.role in ('teacher', 'admin')) or
    (new.audience = 'students' and p.role = 'student' and (new.class_id is null or exists (
      select 1 from public.class_enrollments e join public.classes c on c.id = e.class_id
      where e.student_id = p.id
        and e.class_id = new.class_id
        and e.status = 'active'
        and (e.left_at is null or e.left_at > now())
        and c.status = 'active'
    )))
  )
  on conflict (recipient_id, event_key) do nothing;
  return new;
end;
$$;
revoke all on function private.notify_announcement() from public, anon, authenticated;

create or replace function private.publish_complete_report(p_report uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.monthly_reports; subjects jsonb; version_id uuid; cohort_name text;
begin
  select * into r from public.monthly_reports where id = p_report for update;
  if not found or r.class_id is null or (jsonb_array_length(r.required_subjects) = 0 and r.revision = 0) then return; end if;
  if exists(
    select 1 from jsonb_array_elements(r.required_subjects) item
    left join public.subject_performance p
      on p.class_subject_id = (item->>'subject_id')::uuid
      and p.student_id = r.student_id
      and p.period_start = r.period_start
    where p.submitted_at is null or (item->>'class_id')::uuid is distinct from r.class_id
  ) then return; end if;
  select coalesce(
    jsonb_agg(
      item || jsonb_build_object(
        'score', p.score,
        'note', coalesce(p.note, ''),
        'teacher_name', coalesce(teacher.full_name, 'Aura University')
      ) order by item->>'subject_name', item->>'subject_id'
    ),
    '[]'::jsonb
  )
  into subjects
  from jsonb_array_elements(r.required_subjects) item
  join public.subject_performance p
    on p.class_subject_id = (item->>'subject_id')::uuid
    and p.student_id = r.student_id
    and p.period_start = r.period_start
  left join public.profiles teacher on teacher.id = p.submitted_by;
  if exists(
    select 1 from public.monthly_report_versions
    where report_id = r.id and revision = r.revision and snapshot->'subjects' = subjects
  ) then return; end if;
  select name into cohort_name from public.classes where id = r.class_id;
  insert into public.monthly_report_versions(report_id, revision, snapshot)
  values (
    r.id,
    r.revision + 1,
    jsonb_build_object(
      'month', to_char(r.period_start, 'YYYY-MM'),
      'class_id', r.class_id,
      'class_name', cohort_name,
      'withdrawn', jsonb_array_length(subjects) = 0,
      'subjects', subjects
    )
  ) returning id into version_id;
  update public.monthly_reports set revision = r.revision + 1, published_at = now() where id = r.id;
  insert into public.notifications(recipient_id, kind, event_key, title, body, target)
  values (
    r.student_id,
    'monthly_report',
    'report:' || version_id,
    case when r.revision = 0 then 'Your monthly report is ready' else 'Your monthly report has been updated' end,
    cohort_name || ' · ' || to_char(r.period_start, 'FMMonth YYYY') ||
      case
        when jsonb_array_length(subjects) = 0 then ' · No evaluation is required for this month.'
        else ' · All ' || jsonb_array_length(r.required_subjects) || ' subject evaluations submitted.'
      end,
    jsonb_build_object(
      'view', 'performance',
      'cohort', r.class_id,
      'report', version_id,
      'course_name', cohort_name,
      'month', to_char(r.period_start, 'YYYY-MM'),
      'subject_count', jsonb_array_length(subjects),
      'withdrawn', jsonb_array_length(subjects) = 0,
      'is_update', r.revision > 0
    )
  ) on conflict (recipient_id, event_key) do nothing;
end;
$$;
revoke all on function private.publish_complete_report(uuid) from public, anon, authenticated;

-- Alert only for incomplete/poor homework when homework tracking is enabled on the cohort.
create or replace function private.notify_homework_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lesson public.lessons; v_subject text; v_homework_enabled boolean := true;
begin
  if tg_op = 'UPDATE' and (new.lesson_id <> old.lesson_id or new.student_id <> old.student_id) then
    raise exception 'Homework identity cannot be changed';
  end if;
  if tg_op = 'UPDATE' then new.notification_revision := old.notification_revision; else new.notification_revision := 0; end if;
  if auth.uid() is null or (tg_op = 'INSERT' and new.status = 'completed' and new.updated_by is null) then return new; end if; -- Generated registers are silent.
  select * into lesson from public.lessons where id = new.lesson_id;
  if not private.is_teacher_of_subject(lesson.class_subject_id)
    or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active') then
    raise exception 'Not authorized to update homework';
  end if;
  if not exists(select 1 from public.class_enrollments where class_id = lesson.class_id and student_id = new.student_id) then
    raise exception 'Student is not enrolled in this cohort';
  end if;
  new.updated_by := auth.uid(); new.updated_at := now();
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  if tg_op = 'INSERT' and new.status in ('completed', 'not_assigned') then return new; end if;
  new.notification_revision := new.notification_revision + 1;
  update public.notifications set resolved_at = now()
  where recipient_id = new.student_id
    and kind = 'homework'
    and target->>'lesson' = new.lesson_id::text
    and resolved_at is null;
  select coalesce((c.learning_features->>'homework')::boolean, true) into v_homework_enabled
  from public.classes c where c.id = lesson.class_id;
  if new.status not in ('completed', 'not_assigned')
    and lesson.status <> 'cancelled'
    and v_homework_enabled
    and exists (select 1 from public.profiles where id = new.student_id and status = 'active') then
    select s.name into v_subject
    from public.class_subjects cs join public.subjects s on s.id = cs.subject_id
    where cs.id = lesson.class_subject_id;
    insert into public.notifications(recipient_id, kind, event_key, title, body, target)
    values (
      new.student_id,
      'homework',
      'homework:' || new.lesson_id || ':' || new.notification_revision,
      case new.status when 'poor' then 'Homework needs improvement' else 'Homework not completed' end,
      coalesce(v_subject, lesson.title),
      jsonb_build_object(
        'view', 'assignments',
        'lesson', new.lesson_id,
        'lesson_starts_at', lesson.starts_at,
        'lesson_subject', coalesce(v_subject, lesson.title),
        'homework_status', new.status
      )
    ) on conflict (recipient_id, event_key) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_homework_change() from public, anon, authenticated;

create or replace function private.resolve_homework_notifications_on_lesson_cancel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.notifications
  set resolved_at = now()
  where kind = 'homework'
    and target->>'lesson' = new.id::text
    and resolved_at is null;
  return new;
end;
$$;
revoke all on function private.resolve_homework_notifications_on_lesson_cancel() from public, anon, authenticated;
drop trigger if exists resolve_homework_notifications_on_lesson_cancel on public.lessons;
create trigger resolve_homework_notifications_on_lesson_cancel
  after update of status on public.lessons
  for each row
  when (new.status = 'cancelled' and old.status is distinct from 'cancelled')
  execute function private.resolve_homework_notifications_on_lesson_cancel();

-- Notify required teacher evaluations AND unlocked exam results (without duplicating on score edits).
create or replace function private.notify_teacher_evaluation_required() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  exam text;
  available boolean;
  required boolean;
  has_receipt boolean;
  pending boolean;
  student_active boolean;
  event text;
  exam_event text;
  course_name text;
begin
  if auth.uid() is null or private.certificate_role() is null then return new; end if;
  if private.certificate_role() not in ('teacher', 'admin') then return new; end if;
  select name into course_name from public.classes where id = new.class_id;
  select exists(
    select 1 from public.profiles where id = new.student_id and role = 'student' and status = 'active'
  ) into student_active;

  foreach exam in array array['midterm', 'final'] loop
    event := 'teacher-evaluation/' || new.class_id || '/' || exam;
    exam_event := 'exam-result/' || new.class_id || '/' || exam;
    available := case exam
      when 'midterm' then (new.midterm_score is not null or new.midterm_url <> '')
      else (new.final_score is not null or new.final_url <> '')
    end;
    required := case exam
      when 'midterm' then new.midterm_evaluation_required
      else new.final_evaluation_required
    end;
    has_receipt := exists(
      select 1 from private.teacher_evaluation_receipts e
      where e.class_id = new.class_id and e.student_id = new.student_id and e.component = exam
    );
    pending := available and required and not has_receipt;

    if pending and student_active then
      insert into public.notifications(recipient_id, kind, event_key, title, body, target)
      values (
        new.student_id,
        'teacher_evaluation',
        event,
        'Please evaluate your teacher',
        'Complete the teacher evaluation to view your exam result.',
        jsonb_build_object('view', 'performance', 'cohort', new.class_id, 'evaluation', exam, 'course_name', course_name)
      )
      on conflict (recipient_id, event_key) do update set
        resolved_at = null,
        read_at = null,
        created_at = now(),
        target = excluded.target
        where public.notifications.resolved_at is not null;
    else
      update public.notifications set resolved_at = now()
      where recipient_id = new.student_id and event_key = event and resolved_at is null;
    end if;

    if available and (not required or has_receipt) and student_active then
      insert into public.notifications(recipient_id, kind, event_key, title, body, target)
      values (
        new.student_id,
        'exam',
        exam_event,
        'Exam result available',
        'Your exam result is now available.',
        jsonb_build_object('view', 'performance', 'cohort', new.class_id, 'exam', exam, 'course_name', course_name)
      )
      on conflict (recipient_id, event_key) do nothing;
    else
      update public.notifications set resolved_at = now()
      where recipient_id = new.student_id and event_key = exam_event and resolved_at is null;
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.notify_teacher_evaluation_required() from public, anon, authenticated;

-- Notify students when a certificate is issued (NEVER on update/revocation).
create or replace function private.notify_certificate_issued() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_course_name text;
begin
  if new.revoked_at is not null then return new; end if;
  if not exists (
    select 1 from public.profiles where id = new.student_id and role = 'student' and status = 'active'
  ) then return new; end if;
  select name into v_course_name from public.classes where id = new.class_id;
  insert into public.notifications(recipient_id, kind, event_key, title, body, target)
  values (
    new.student_id,
    'certificate',
    'certificate:' || new.id,
    'Your certificate is ready',
    'Your course certificate is now available.',
    jsonb_build_object(
      'view', 'performance',
      'cohort', new.class_id,
      'course_name', coalesce(v_course_name, new.title)
    )
  ) on conflict (recipient_id, event_key) do nothing;
  return new;
end;
$$;
revoke all on function private.notify_certificate_issued() from public, anon, authenticated;
drop trigger if exists notify_certificate_issued on public.certificates;
create trigger notify_certificate_issued
  after insert on public.certificates
  for each row execute function private.notify_certificate_issued();

-- Legacy cohort payment coverage reminders: scoped to payment:% keys so managed reminders/receipts are untouched.
create or replace function private.generate_payment_reminders(p_now timestamptz default now(), p_student uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  -- Lock accounts so coverage edits and the scheduler cannot leave a stale active reminder.
  perform 1 from public.billing_accounts b where (p_student is null or b.student_id = p_student) order by b.student_id for update;
  update public.notifications n set resolved_at = now()
  where n.kind = 'payment'
    and n.resolved_at is null
    and n.event_key like 'payment:%'
    and n.target ? 'paid_through'
    and (p_student is null or n.recipient_id = p_student)
    and not exists (
      select 1
      from public.cohort_student_billing b
      join public.class_enrollments e using (class_id, student_id)
      where b.student_id = n.recipient_id
        and b.class_id::text = n.target->>'cohort'
        and b.paid_through::text = n.target->>'paid_through'
        and e.status = 'active'
        and (e.left_at is null or e.left_at > p_now)
    );
  insert into public.notifications(recipient_id, kind, event_key, title, body, target)
  select
    b.student_id,
    'payment',
    'payment:' || b.class_id || ':' || b.paid_through,
    'Payment coverage ends soon',
    b.class_name || ': your payment coverage ends on ' || to_char(b.paid_through, 'DD Mon YYYY') || '.',
    jsonb_build_object(
      'view', 'billing',
      'cohort', b.class_id,
      'paid_through', b.paid_through,
      'course_name', b.class_name,
      'payment_state', 'coverage_ending'
    )
  from public.cohort_student_billing b
  join public.class_enrollments e using (class_id, student_id)
  join public.profiles p on p.id = b.student_id
  where e.status = 'active'
    and (e.left_at is null or e.left_at > p_now)
    and p.role = 'student'
    and p.status = 'active'
    and b.paid_through is not null
    and (p_student is null or b.student_id = p_student)
    and p_now >= (((b.paid_through - 7) + time '09:00') at time zone 'Asia/Dubai')
    and (p_now at time zone 'Asia/Dubai')::date <= b.paid_through
  on conflict (recipient_id, event_key) do update set
    resolved_at = null,
    target = excluded.target
    where public.notifications.resolved_at is not null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function private.generate_payment_reminders(timestamptz, uuid) from public, anon, authenticated;

-- Teacher daily digest for unmarked past-lesson attendance (auto-resolves once caught up).
create or replace function private.generate_unmarked_attendance_digests(p_now timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_digest_date text := to_char((p_now at time zone 'Asia/Dubai')::date, 'YYYY-MM-DD');
  v_count integer := 0;
begin
  with unmarked_lessons as (
    select
      lt.teacher_id,
      l.id as lesson_id,
      c.timezone,
      l.starts_at + make_interval(mins => l.duration_minutes) as ended_at
    from public.lesson_teachers lt
    join public.profiles t on t.id = lt.teacher_id and t.status = 'active' and t.role = 'teacher'
    join public.lessons l on l.id = lt.lesson_id
    join public.classes c on c.id = l.class_id
    where l.status <> 'cancelled'
      and c.status = 'active'
      and coalesce((c.learning_features->>'attendance')::boolean, true)
      and l.starts_at >= p_now - interval '14 days'
      and l.starts_at + make_interval(mins => l.duration_minutes) <= p_now - interval '2 hours'
      and exists (
        select 1
        from public.class_enrollments e
        join public.profiles sp on sp.id = e.student_id and sp.role = 'student' and sp.status = 'active'
        where e.class_id = l.class_id
          and e.status = 'active'
          and (e.enrolled_at at time zone 'UTC')::date <= (l.starts_at at time zone c.timezone)::date
          and (e.left_at is null or e.left_at > l.starts_at)
          and not exists (
            select 1
            from private.student_billing_pauses bp
            where bp.class_id = e.class_id
              and bp.student_id = e.student_id
              and l.starts_at >= bp.paused_at
              and l.starts_at < bp.resumed_at
          )
          and not exists (
            select 1
            from private.course_platform_records r,
                 jsonb_array_elements(coalesce(r.data->'pauses', '[]'::jsonb)) p
            where c.course_platform_id is not null
              and r.kind = 'enrollments'
              and r.data->>'courseId' = c.course_platform_id
              and r.data->>'studentId' = e.student_id::text
              and to_char((l.starts_at at time zone c.timezone)::date, 'YYYY-MM-DD') >= p->>'from'
              and (p->>'until' is null or to_char((l.starts_at at time zone c.timezone)::date, 'YYYY-MM-DD') < p->>'until')
          )
          and not exists (
            select 1 from public.attendance a
            where a.lesson_id = l.id and a.student_id = e.student_id
          )
      )
  ),
  resolved_teachers as (
    update public.notifications n
    set resolved_at = now()
    where n.kind = 'attendance'
      and n.resolved_at is null
      and not exists (
        select 1 from unmarked_lessons u where u.teacher_id = n.recipient_id
      )
    returning n.id
  ),
  teacher_summary as (
    select
      u.teacher_id,
      count(distinct u.lesson_id)::integer as unmarked_count
    from unmarked_lessons u
    group by u.teacher_id
    having bool_or(
      extract(hour from (p_now at time zone u.timezone)) >= 18
      or u.ended_at <= p_now - interval '12 hours'
    )
  )
  insert into public.notifications(recipient_id, kind, event_key, title, body, target)
  select
    ts.teacher_id,
    'attendance',
    'attendance-unmarked:' || v_digest_date,
    'Unmarked lesson attendance',
    'You have unmarked attendance for past lessons.',
    jsonb_build_object(
      'view', 'attendance',
      'unmarked_count', ts.unmarked_count,
      'digest_date', v_digest_date
    )
  from teacher_summary ts
  on conflict (recipient_id, event_key) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function private.generate_unmarked_attendance_digests(timestamptz) from public, anon, authenticated;

-- Service-only RPC for syncing notifications produced by the managed course platform.
create or replace function public.sync_course_platform_notifications(
  p_items jsonb default '[]'::jsonb,
  p_resolve jsonb default '[]'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_rule jsonb;
  v_target jsonb;
  v_recipient uuid;
  v_course_platform_id text;
  v_event_key text;
  v_prefix text;
  v_keep text[];
  v_reactivate boolean;
  v_inserted integer := 0;
  v_resolved integer := 0;
  v_rows integer;
begin
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_resolve, '[]'::jsonb)) <> 'array' then
    raise exception 'Notification sync payloads must be JSON arrays';
  end if;

  for v_rule in select value from jsonb_array_elements(coalesce(p_resolve, '[]'::jsonb)) loop
    v_recipient := nullif(v_rule->>'recipient_id', '')::uuid;
    v_event_key := nullif(v_rule->>'event_key', '');
    v_prefix := nullif(v_rule->>'event_key_prefix', '');
    if v_event_key is null and v_prefix is null then
      continue;
    end if;
    if v_rule ? 'keep_event_keys' and jsonb_typeof(v_rule->'keep_event_keys') = 'array' then
      select coalesce(array_agg(k), '{}'::text[])
      into v_keep
      from jsonb_array_elements_text(v_rule->'keep_event_keys') k;
    else
      v_keep := '{}'::text[];
    end if;

    update public.notifications n
    set resolved_at = now()
    where n.resolved_at is null
      and (v_recipient is null or n.recipient_id = v_recipient)
      and (v_event_key is null or n.event_key = v_event_key)
      and (v_prefix is null or left(n.event_key, length(v_prefix)) = v_prefix)
      and not (n.event_key = any(v_keep));
    get diagnostics v_rows = row_count;
    v_resolved := v_resolved + v_rows;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_recipient := nullif(v_item->>'recipient_id', '')::uuid;
    v_event_key := nullif(v_item->>'event_key', '');
    if v_recipient is null or v_event_key is null then
      continue;
    end if;
    if not exists (
      select 1 from public.profiles p where p.id = v_recipient and p.status = 'active'
    ) then
      continue;
    end if;

    v_target := coalesce(v_item->'target', '{}'::jsonb);
    v_course_platform_id := nullif(v_item->>'course_platform_id', '');
    if v_course_platform_id is not null and nullif(v_target->>'cohort', '') is null then
      v_target := v_target || jsonb_build_object('cohort', private.course_platform_uuid(v_course_platform_id));
    end if;

    v_reactivate := coalesce((v_item->>'reactivate')::boolean, false);
    if v_reactivate then
      insert into public.notifications(recipient_id, kind, event_key, title, body, target)
      values (
        v_recipient,
        v_item->>'kind',
        v_event_key,
        coalesce(v_item->>'title', ''),
        coalesce(v_item->>'body', ''),
        v_target
      )
      on conflict (recipient_id, event_key) do update set
        resolved_at = null,
        read_at = null,
        created_at = now(),
        title = excluded.title,
        body = excluded.body,
        target = excluded.target
      where public.notifications.resolved_at is not null;
    else
      insert into public.notifications(recipient_id, kind, event_key, title, body, target)
      values (
        v_recipient,
        v_item->>'kind',
        v_event_key,
        coalesce(v_item->>'title', ''),
        coalesce(v_item->>'body', ''),
        v_target
      )
      on conflict (recipient_id, event_key) do nothing;
    end if;
    get diagnostics v_rows = row_count;
    v_inserted := v_inserted + v_rows;
  end loop;

  return jsonb_build_object('inserted', v_inserted, 'resolved', v_resolved);
end;
$$;
revoke all on function public.sync_course_platform_notifications(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.sync_course_platform_notifications(jsonb, jsonb) to service_role;

-- Skip Edge Function invocation completely when no push jobs are ready to send.
create or replace function private.request_web_push_delivery() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_token text;
begin
  if not exists (
    select 1 from private.web_push_jobs
    where status in ('pending', 'sending')
      and next_attempt_at <= now()
      and attempts < 5
  ) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'aura_web_push_project_url' limit 1;
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'aura_web_push_job_token' limit 1;
  if v_url is null or v_token is null then return; end if;
  if v_url !~ '^https://[a-z0-9]+[.]supabase[.]co$' then raise exception 'Invalid push project URL'; end if;
  perform net.http_post(
    url := v_url || '/functions/v1/web-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-web-push-token', v_token),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;
revoke all on function private.request_web_push_delivery() from public, anon, authenticated;

create or replace function private.run_notification_schedule() returns void
language plpgsql security definer set search_path = '' as $$
declare v_reminders integer := 0;
begin
  v_reminders := private.generate_payment_reminders();
  perform private.generate_unmarked_attendance_digests();
  insert into private.notification_job_runs(reminders_created) values (v_reminders);
  delete from private.web_push_jobs where completed_at < now() - interval '7 days';
  delete from public.notifications where coalesce(read_at, resolved_at) < now() - interval '365 days';
  delete from private.notification_job_runs where ran_at < now() - interval '90 days';
end;
$$;
revoke all on function private.run_notification_schedule() from public, anon, authenticated;

-- Include kind (still omitting private title/body) for privacy-safe category lock-screen copy.
create or replace function public.claim_web_push_jobs(p_limit integer default 20) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  delete from private.web_push_jobs where completed_at < now() - interval '7 days';
  update private.web_push_jobs j set status = 'skipped', completed_at = now(), lease = null
    where j.status in ('pending', 'sending') and (
      j.created_at < now() - interval '1 day' or j.attempts >= 5 and j.next_attempt_at <= now() or not exists (
        select 1 from public.notifications n
        join public.web_push_subscriptions s on s.id = j.subscription_id and s.user_id = n.recipient_id
        join public.profiles p on p.id = s.user_id and p.status = 'active'
        where n.id = j.notification_id and n.read_at is null and n.resolved_at is null
      )
    );
  with ready as (
    select id from private.web_push_jobs where status in ('pending', 'sending')
      and next_attempt_at <= now() and attempts < 5
      order by next_attempt_at, id for update skip locked limit greatest(1, least(coalesce(p_limit, 20), 50))
  ), claimed as (
    update private.web_push_jobs j set status = 'sending', attempts = j.attempts + 1,
      lease = gen_random_uuid(), next_attempt_at = now() + interval '5 minutes'
      from ready r where r.id = j.id returning j.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', j.id,
    'lease', j.lease,
    'subscription_id', s.id,
    'notification_id', n.id,
    'kind', n.kind,
    'endpoint', s.endpoint,
    'keys', jsonb_build_object('p256dh', s.p256dh, 'auth', s.auth),
    'locale', s.locale,
    'target', n.target
  )), '[]'::jsonb) into v_result from claimed j
  join public.web_push_subscriptions s on s.id = j.subscription_id
  join public.notifications n on n.id = j.notification_id;
  return v_result;
end;
$$;
revoke all on function public.claim_web_push_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_web_push_jobs(integer) to service_role;

-- Allow both active teachers and active admins to run device test sends.
create or replace function public.claim_web_push_test(p_endpoint text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and status = 'active' and role in ('teacher', 'admin')
  ) then return false; end if;
  update public.web_push_subscriptions set last_test_at = now()
    where endpoint = p_endpoint and user_id = auth.uid()
      and (last_test_at is null or last_test_at < now() - interval '1 minute')
    returning id into v_id;
  return v_id is not null;
end;
$$;
revoke all on function public.claim_web_push_test(text) from public, anon;
grant execute on function public.claim_web_push_test(text) to authenticated;

-- Passive health metrics only (never generates administrator notifications).
create or replace function private.notification_health() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_last timestamptz; v_failed bigint := 0;
begin
  if auth.uid() is null or private.current_user_role() <> 'admin'
    or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active') then
    raise exception 'Administrator access required';
  end if;
  select max(ran_at) into v_last from private.notification_job_runs;
  if to_regclass('cron.job_run_details') is not null then
    execute 'select count(*) from cron.job_run_details d join cron.job j using(jobid) where j.jobname = ''aura-notifications-hourly'' and d.status = ''failed'' and d.start_time > now() - interval ''24 hours''' into v_failed;
  end if;
  return jsonb_build_object(
    'last_run', v_last,
    'failed_runs', v_failed,
    'missing_billing_dates', (
      select count(*)
      from public.cohort_student_billing b
      join public.class_enrollments e using (class_id, student_id)
      join public.profiles p on p.id = b.student_id
      where b.paid_through is null
        and e.status = 'active'
        and (e.left_at is null or e.left_at > now())
        and p.status = 'active'
        and p.role = 'student'
    ),
    'push_pending', (
      select count(*)
      from private.web_push_jobs
      where status in ('pending', 'sending')
        and attempts < 5
    ),
    'push_failed_24h', (
      select count(*)
      from private.web_push_jobs
      where status = 'failed'
        and completed_at > now() - interval '24 hours'
    )
  );
end;
$$;
revoke all on function private.notification_health() from public, anon, authenticated;
grant execute on function private.notification_health() to authenticated;

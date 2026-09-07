-- Durable in-app delivery. Existing scores remain drafts; no historical alerts are sent.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('announcement', 'monthly_report', 'homework', 'payment')),
  event_key text not null,
  title text not null,
  body text not null,
  target jsonb not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  resolved_at timestamptz,
  unique (recipient_id, event_key)
);
create index notifications_inbox_idx on public.notifications(recipient_id, created_at desc, id desc);
create index notifications_unread_idx on public.notifications(recipient_id) where read_at is null and resolved_at is null;
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
create policy notifications_read_own on public.notifications for select to authenticated
using (recipient_id = (select auth.uid()) and exists (
  select 1 from public.profiles where id = (select auth.uid()) and status = 'active'
));

create table public.monthly_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  period_start date not null check (extract(day from period_start) = 1),
  required_subjects jsonb not null check (jsonb_typeof(required_subjects) = 'array'),
  revision integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (student_id, period_start)
);
create table public.monthly_report_versions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.monthly_reports(id) on delete cascade,
  revision integer not null,
  snapshot jsonb not null,
  published_at timestamptz not null default now(),
  unique (report_id, revision)
);
create table public.monthly_report_reconciliations (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.monthly_reports(id) on delete cascade,
  previous_subjects jsonb not null,
  required_subjects jsonb not null,
  reason text not null check (length(btrim(reason)) > 0),
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index monthly_report_reconciliations_report_idx on public.monthly_report_reconciliations(report_id);
create index monthly_report_reconciliations_actor_idx on public.monthly_report_reconciliations(changed_by);
alter table public.monthly_reports enable row level security;
alter table public.monthly_report_versions enable row level security;
alter table public.monthly_report_reconciliations enable row level security;
revoke all on public.monthly_reports, public.monthly_report_versions, public.monthly_report_reconciliations from anon, authenticated;
grant select on public.monthly_reports, public.monthly_report_versions, public.monthly_report_reconciliations to authenticated;
-- Combined reports may contain subjects outside a teacher's assignment. Only the student/admin
-- can read the combined snapshot. Staff progress is returned by a separately scoped RPC.
create policy monthly_reports_read on public.monthly_reports for select to authenticated
using (((student_id = (select auth.uid()) and revision > 0) or private.current_user_role() = 'admin')
  and exists(select 1 from public.profiles where id = (select auth.uid()) and status = 'active'));
create policy monthly_report_versions_read on public.monthly_report_versions for select to authenticated
using (exists (select 1 from public.monthly_reports r where r.id = report_id));
create policy monthly_report_reconciliations_read on public.monthly_report_reconciliations for select to authenticated
using (private.current_user_role() = 'admin');

alter table public.subject_performance add column submitted_at timestamptz;
alter table public.subject_performance add column submitted_by uuid references public.profiles(id) on delete set null;
create index subject_performance_submitted_by_idx on public.subject_performance(submitted_by);
-- All score writes go through the authenticated submission transaction.
revoke insert, update, delete on public.subject_performance from authenticated;
drop policy subject_performance_select_authorized on public.subject_performance;
create policy subject_performance_read_staff on public.subject_performance for select to authenticated
using (private.current_user_role() = 'admin' or private.is_teacher_of_subject(class_subject_id));

create function private.report_subjects(p_student uuid, p_period date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('subject_id', s.id, 'class_id', c.id,
    'subject_name', names.name, 'class_name', c.name) order by c.name, names.name, s.id), '[]'::jsonb)
  from public.class_enrollments e
  join public.classes c on c.id = e.class_id
  join public.class_subjects s on s.class_id = c.id
  join public.subjects names on names.id = s.subject_id
  where e.student_id = p_student and c.status <> 'draft'
    and e.enrolled_at < ((p_period + interval '1 month')::timestamp at time zone 'Asia/Dubai')
    and (e.left_at is null or e.left_at >= (p_period::timestamp at time zone 'Asia/Dubai'))
    and (e.status = 'active' or e.left_at is not null)
    and s.created_at < ((p_period + interval '1 month')::timestamp at time zone 'Asia/Dubai')
    and (s.archived_at is null or s.archived_at >= (p_period::timestamp at time zone 'Asia/Dubai'));
$$;
revoke all on function private.report_subjects(uuid, date) from public, anon, authenticated;

create function private.publish_complete_report(p_report uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.monthly_reports; v_subjects jsonb; v_snapshot jsonb; v_version uuid;
begin
  select * into r from public.monthly_reports where id = p_report for update;
  if not found or jsonb_array_length(r.required_subjects) = 0 then return; end if;
  if exists (
    select 1 from jsonb_array_elements(r.required_subjects) item
    left join public.subject_performance p on p.class_subject_id = (item->>'subject_id')::uuid
      and p.student_id = r.student_id and p.period_start = r.period_start
    where p.submitted_at is null
  ) then return; end if;
  select jsonb_agg(item || jsonb_build_object('score', p.score, 'note', coalesce(p.note, ''),
    'teacher_name', coalesce(teacher.full_name, 'Aura University')) order by item->>'class_name', item->>'subject_name')
  into v_subjects from jsonb_array_elements(r.required_subjects) item
  join public.subject_performance p on p.class_subject_id = (item->>'subject_id')::uuid
    and p.student_id = r.student_id and p.period_start = r.period_start
  left join public.profiles teacher on teacher.id = p.submitted_by;
  -- An identical resubmission is not a new report. Published copies never change.
  if exists (select 1 from public.monthly_report_versions where report_id = r.id
    and revision = r.revision and snapshot->'subjects' = v_subjects) then return; end if;
  v_snapshot := jsonb_build_object('month', to_char(r.period_start, 'YYYY-MM'), 'subjects', v_subjects);
  insert into public.monthly_report_versions(report_id, revision, snapshot)
  values(r.id, r.revision + 1, v_snapshot) returning id into v_version;
  update public.monthly_reports set revision = r.revision + 1, published_at = now() where id = r.id;
  insert into public.notifications(recipient_id, kind, event_key, title, body, target)
  values(r.student_id, 'monthly_report', 'report:' || v_version,
    case when r.revision = 0 then 'Your monthly report is ready' else 'Your monthly report has been updated' end,
    to_char(r.period_start, 'FMMonth YYYY') || ' · All ' || jsonb_array_length(r.required_subjects) || ' subject evaluations submitted.',
    jsonb_build_object('view', 'performance', 'report', v_version))
  on conflict (recipient_id, event_key) do nothing;
end;
$$;
revoke all on function private.publish_complete_report(uuid) from public, anon, authenticated;

create function private.save_subject_evaluation(p_subject uuid, p_student uuid, p_period date, p_score numeric, p_note text, p_submit boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_report public.monthly_reports;
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active')
    or not private.is_teacher_of_subject(p_subject) then raise exception 'Not authorized to evaluate this subject'; end if;
  if p_period is null or extract(day from p_period) <> 1 or p_period > date_trunc('month', now() at time zone 'Asia/Dubai')::date
    or p_score is null or p_score < 0 or p_score > 100 or p_score = 'NaN'::numeric or p_submit is null then
    raise exception 'A current or past month and a score from 0 to 100 are required'; end if;
  if not exists(select 1 from public.profiles where id = p_student and role = 'student') then raise exception 'Student not found'; end if;
  insert into public.monthly_reports(student_id, period_start, required_subjects)
  values(p_student, p_period, private.report_subjects(p_student, p_period)) on conflict (student_id, period_start) do nothing;
  -- Lock BEFORE writing any subject: simultaneous final submissions cannot miss one another.
  select * into v_report from public.monthly_reports where student_id = p_student and period_start = p_period for update;
  if not exists(select 1 from jsonb_array_elements(v_report.required_subjects) item where item->>'subject_id' = p_subject::text) then
    raise exception 'Subject is not on this monthly report. Ask an administrator to reconcile the checklist.'; end if;
  insert into public.subject_performance(class_subject_id, student_id, period_start, score, note, updated_by, updated_at, submitted_at, submitted_by)
  values(p_subject, p_student, p_period, p_score, nullif(btrim(p_note), ''), auth.uid(), now(),
    case when p_submit then now() end, case when p_submit then auth.uid() end)
  on conflict(class_subject_id, student_id, period_start) do update set
    score = excluded.score, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at,
    submitted_at = excluded.submitted_at, submitted_by = excluded.submitted_by;
  if p_submit then perform private.publish_complete_report(v_report.id); end if;
end;
$$;
revoke all on function private.save_subject_evaluation(uuid, uuid, date, numeric, text, boolean) from public, anon, authenticated;
grant execute on function private.save_subject_evaluation(uuid, uuid, date, numeric, text, boolean) to authenticated;
create function public.save_subject_evaluation(p_subject uuid, p_student uuid, p_period date, p_score numeric, p_note text, p_submit boolean)
returns void language sql security invoker set search_path = '' as $$
  select private.save_subject_evaluation(p_subject, p_student, p_period, p_score, p_note, p_submit);
$$;
revoke all on function public.save_subject_evaluation(uuid, uuid, date, numeric, text, boolean) from public, anon;
grant execute on function public.save_subject_evaluation(uuid, uuid, date, numeric, text, boolean) to authenticated;

create function private.monthly_report_progress(p_period date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or private.current_user_role() not in ('teacher', 'admin')
    or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active') then raise exception 'Staff access required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('student_id', p.id, 'student_name', p.full_name,
    'report_id', r.id, 'revision', coalesce(r.revision, 0), 'published_at', r.published_at,
    'subjects', (select coalesce(jsonb_agg(item || jsonb_build_object('submitted', score.submitted_at is not null,
      'can_edit', private.is_teacher_of_subject((item->>'subject_id')::uuid))), '[]'::jsonb)
      from jsonb_array_elements(coalesce(r.required_subjects, private.report_subjects(p.id, p_period))) item
      left join public.subject_performance score on score.class_subject_id = (item->>'subject_id')::uuid
        and score.student_id = p.id and score.period_start = p_period),
    'current_subjects', private.report_subjects(p.id, p_period)) order by p.full_name), '[]'::jsonb)
  into result from public.profiles p left join public.monthly_reports r on r.student_id = p.id and r.period_start = p_period
  where p.role = 'student' and (private.current_user_role() = 'admin' or private.can_manage_student(p.id));
  return result;
end;
$$;
revoke all on function private.monthly_report_progress(date) from public, anon, authenticated;
grant execute on function private.monthly_report_progress(date) to authenticated;
create function public.monthly_report_progress(p_period date) returns jsonb language sql security invoker set search_path = '' as $$
  select private.monthly_report_progress(p_period);
$$;
revoke all on function public.monthly_report_progress(date) from public, anon;
grant execute on function public.monthly_report_progress(date) to authenticated;

create function private.reconcile_monthly_report(p_report uuid, p_subjects uuid[], p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.monthly_reports; v_subjects jsonb;
begin
  if auth.uid() is null or private.current_user_role() <> 'admin'
    or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active') then raise exception 'Administrator access required'; end if;
  if coalesce(length(btrim(p_reason)), 0) = 0 or coalesce(cardinality(p_subjects), 0) = 0 then raise exception 'Select required subjects and give a reason'; end if;
  select * into r from public.monthly_reports where id = p_report for update;
  if not found then raise exception 'Report not found'; end if;
  select jsonb_agg(item order by item->>'class_name', item->>'subject_name') into v_subjects
  from (select distinct on (item->>'subject_id') item from jsonb_array_elements(
    r.required_subjects || private.report_subjects(r.student_id, r.period_start)) item
    where (item->>'subject_id')::uuid = any(p_subjects)) subjects;
  if coalesce(jsonb_array_length(v_subjects), 0) <> cardinality(p_subjects) then raise exception 'Invalid or duplicate subject selection'; end if;
  insert into public.monthly_report_reconciliations(report_id, previous_subjects, required_subjects, reason, changed_by)
  values(r.id, r.required_subjects, v_subjects, btrim(p_reason), auth.uid());
  update public.monthly_reports set required_subjects = v_subjects where id = r.id;
  perform private.publish_complete_report(r.id);
end;
$$;
revoke all on function private.reconcile_monthly_report(uuid, uuid[], text) from public, anon, authenticated;
grant execute on function private.reconcile_monthly_report(uuid, uuid[], text) to authenticated;
create function public.reconcile_monthly_report(p_report uuid, p_subjects uuid[], p_reason text)
returns void language sql security invoker set search_path = '' as $$
  select private.reconcile_monthly_report(p_report, p_subjects, p_reason);
$$;
revoke all on function public.reconcile_monthly_report(uuid, uuid[], text) from public, anon;
grant execute on function public.reconcile_monthly_report(uuid, uuid[], text) to authenticated;

create function private.mark_notifications_read(p_id uuid, p_before timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active') then raise exception 'Sign in required'; end if;
  update public.notifications set read_at = now() where recipient_id = auth.uid() and read_at is null
    and ((p_id is not null and id = p_id) or (p_id is null and created_at <= least(p_before, now())));
end;
$$;
revoke all on function private.mark_notifications_read(uuid, timestamptz) from public, anon, authenticated;
grant execute on function private.mark_notifications_read(uuid, timestamptz) to authenticated;
create function public.mark_notifications_read(p_id uuid default null, p_before timestamptz default now())
returns void language sql security invoker set search_path = '' as $$
  select private.mark_notifications_read(p_id, p_before);
$$;
revoke all on function public.mark_notifications_read(uuid, timestamptz) from public, anon;
grant execute on function public.mark_notifications_read(uuid, timestamptz) to authenticated;

alter table public.lesson_homework add column notification_revision integer not null default 0;
create function private.notify_homework_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare lesson public.lessons; v_subject text;
begin
  if tg_op = 'UPDATE' and (new.lesson_id <> old.lesson_id or new.student_id <> old.student_id) then raise exception 'Homework identity cannot be changed'; end if;
  if tg_op = 'UPDATE' then new.notification_revision := old.notification_revision; else new.notification_revision := 0; end if;
  if auth.uid() is null or (tg_op = 'INSERT' and new.status = 'completed' and new.updated_by is null) then return new; end if; -- Generated registers are silent.
  select * into lesson from public.lessons where id = new.lesson_id;
  if not private.is_teacher_of_subject(lesson.class_subject_id)
    or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active') then raise exception 'Not authorized to update homework'; end if;
  if not exists(select 1 from public.class_enrollments where class_id = lesson.class_id and student_id = new.student_id) then raise exception 'Student is not enrolled in this cohort'; end if;
  new.updated_by := auth.uid(); new.updated_at := now();
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  if tg_op = 'INSERT' and new.status = 'completed' then return new; end if;
  new.notification_revision := new.notification_revision + 1;
  update public.notifications set resolved_at = now() where recipient_id = new.student_id and kind = 'homework'
    and target->>'lesson' = new.lesson_id::text and resolved_at is null;
  if new.status <> 'completed' and lesson.status <> 'cancelled' then
    select s.name into v_subject from public.class_subjects cs join public.subjects s on s.id = cs.subject_id where cs.id = lesson.class_subject_id;
    insert into public.notifications(recipient_id, kind, event_key, title, body, target)
    values(new.student_id, 'homework', 'homework:' || new.lesson_id || ':' || new.notification_revision,
      case new.status when 'not_assigned' then 'No homework assigned' when 'poor' then 'Homework needs improvement' else 'Homework not completed' end,
      coalesce(v_subject, lesson.title) || ' · ' || to_char(lesson.starts_at at time zone 'Asia/Dubai', 'DD Mon YYYY'),
      jsonb_build_object('view', 'assignments', 'lesson', new.lesson_id)) on conflict(recipient_id, event_key) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_homework_change() from public, anon, authenticated;
create trigger notify_homework_change before insert or update on public.lesson_homework for each row execute function private.notify_homework_change();

-- Tighten both insert AND update: editing an announcement must not bypass audience rules.
drop policy announcements_insert_by_role on public.announcements;
drop policy announcements_update_staff on public.announcements;
create policy announcements_insert_scoped on public.announcements for insert to authenticated with check (
  author_id = (select auth.uid()) and (private.current_user_role() = 'admin' or
    (private.current_user_role() = 'teacher' and audience = 'students' and class_id is not null and private.is_teacher_of_class(class_id)))
);
create policy announcements_update_scoped on public.announcements for update to authenticated
using (private.current_user_role() = 'admin' or author_id = (select auth.uid()))
with check (private.current_user_role() = 'admin' or (author_id = (select auth.uid()) and
  audience = 'students' and class_id is not null and private.is_teacher_of_class(class_id)));
create function private.notify_announcement() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.notifications set resolved_at = now(), body = 'This announcement is no longer available.'
    where kind = 'announcement' and target->>'announcement' = old.id::text;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if new.audience is distinct from old.audience or new.class_id is distinct from old.class_id
      or new.class_subject_id is distinct from old.class_subject_id then raise exception 'Publish a new announcement to change its audience'; end if;
    update public.notifications set title = new.title where kind = 'announcement' and target->>'announcement' = new.id::text;
    return new;
  end if;
  insert into public.notifications(recipient_id, kind, event_key, title, body, target)
  select p.id, 'announcement', 'announcement:' || new.id, new.title, 'New announcement from ' || new.author_name,
    jsonb_build_object('view', 'announcements', 'announcement', new.id)
  from public.profiles p where p.status = 'active' and p.id is distinct from new.author_id and (
    (new.audience = 'staff' and p.role in ('teacher', 'admin')) or
    (new.audience = 'students' and p.role = 'student' and (new.class_id is null or exists (
      select 1 from public.class_enrollments e join public.classes c on c.id = e.class_id
      where e.student_id = p.id and e.class_id = new.class_id and e.status = 'active' and e.left_at is null and c.status = 'active'
    )))
  ) on conflict(recipient_id, event_key) do nothing;
  return new;
end;
$$;
revoke all on function private.notify_announcement() from public, anon, authenticated;
create trigger notify_announcement after insert or update or delete on public.announcements for each row execute function private.notify_announcement();

create index billing_accounts_paid_through_idx on public.billing_accounts(paid_through) where paid_through is not null;
create table private.notification_job_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  reminders_created integer not null
);
revoke all on private.notification_job_runs from public, anon, authenticated;
alter table private.notification_job_runs enable row level security;
create function private.generate_payment_reminders(p_now timestamptz default now(), p_student uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  -- Lock accounts so coverage edits and the scheduler cannot leave a stale active reminder.
  perform 1 from public.billing_accounts b where (p_student is null or b.student_id = p_student) order by b.student_id for update;
  update public.notifications n set resolved_at = now() where n.kind = 'payment' and n.resolved_at is null
    and (p_student is null or n.recipient_id = p_student) and not exists (
      select 1 from public.billing_accounts b where b.student_id = n.recipient_id and b.paid_through::text = n.target->>'paid_through');
  insert into public.notifications(recipient_id, kind, event_key, title, body, target)
  select b.student_id, 'payment', 'payment:' || b.paid_through, 'Payment coverage ends soon',
    'Your payment coverage ends on ' || to_char(b.paid_through, 'DD Mon YYYY') || '.',
    jsonb_build_object('view', 'billing', 'paid_through', b.paid_through)
  from public.billing_accounts b join public.profiles p on p.id = b.student_id
  where p.role = 'student' and p.status = 'active' and b.paid_through is not null
    and (p_student is null or b.student_id = p_student)
    and p_now >= (((b.paid_through - 7) + time '09:00') at time zone 'Asia/Dubai')
    and (p_now at time zone 'Asia/Dubai')::date <= b.paid_through
  on conflict(recipient_id, event_key) do update set resolved_at = null
    where notifications.resolved_at is not null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function private.generate_payment_reminders(timestamptz, uuid) from public, anon, authenticated;
create function private.payment_coverage_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.generate_payment_reminders(now(), new.student_id);
  return new;
end;
$$;
revoke all on function private.payment_coverage_changed() from public, anon, authenticated;
create trigger payment_coverage_changed after insert or update of paid_through on public.billing_accounts for each row execute function private.payment_coverage_changed();
create function private.run_notification_schedule() returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into private.notification_job_runs(reminders_created) values(private.generate_payment_reminders());
  delete from private.notification_job_runs where ran_at < now() - interval '90 days';
end;
$$;
revoke all on function private.run_notification_schedule() from public, anon, authenticated;

create function private.notification_health() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_last timestamptz; v_failed bigint := 0;
begin
  if auth.uid() is null or private.current_user_role() <> 'admin'
    or not exists(select 1 from public.profiles where id = auth.uid() and status = 'active') then raise exception 'Administrator access required'; end if;
  select max(ran_at) into v_last from private.notification_job_runs;
  if to_regclass('cron.job_run_details') is not null then
    execute 'select count(*) from cron.job_run_details d join cron.job j using(jobid) where j.jobname = ''aura-notifications-hourly'' and d.status = ''failed'' and d.start_time > now() - interval ''24 hours''' into v_failed;
  end if;
  return jsonb_build_object('last_run', v_last, 'failed_runs', v_failed,
    'missing_billing_dates', (select count(*) from public.billing_accounts b join public.profiles p on p.id = b.student_id where b.paid_through is null and p.status = 'active' and p.role = 'student'));
end;
$$;
revoke all on function private.notification_health() from public, anon, authenticated;
grant execute on function private.notification_health() to authenticated;
create function public.notification_health() returns jsonb language sql security invoker set search_path = '' as $$ select private.notification_health(); $$;
revoke all on function public.notification_health() from public, anon;
grant execute on function public.notification_health() to authenticated;

-- Platform integration (exercised on hosted Supabase; SQL behavior tested independently).
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('aura-notifications-hourly', '0 * * * *', 'select private.run_notification_schedule()');
alter publication supabase_realtime add table public.notifications;

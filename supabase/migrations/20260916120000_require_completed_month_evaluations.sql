-- Evaluations describe a complete calendar month, so the active month must not
-- be drafted or submitted even if a client bypasses the month picker.
create or replace function private.save_subject_evaluation(
  p_subject uuid,
  p_student uuid,
  p_period date,
  p_score numeric,
  p_note text,
  p_submit boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.monthly_reports;
begin
  if auth.uid() is null
    or not exists (
      select 1
      from public.profiles
      where id = auth.uid() and status = 'active'
    )
    or not private.is_teacher_of_subject(p_subject)
  then
    raise exception 'Not authorized to evaluate this subject';
  end if;

  if p_period is null
    or extract(day from p_period) <> 1
    or p_period >= date_trunc('month', now() at time zone 'Asia/Dubai')::date
    or p_score is null
    or p_score < 0
    or p_score > 100
    or p_score = 'NaN'::numeric
    or p_submit is null
  then
    raise exception 'A completed month and a score from 0 to 100 are required';
  end if;

  if not exists (
    select 1 from public.profiles where id = p_student and role = 'student'
  ) then
    raise exception 'Student not found';
  end if;

  insert into public.monthly_reports(student_id, period_start, required_subjects)
  values(p_student, p_period, private.report_subjects(p_student, p_period))
  on conflict (student_id, period_start) do nothing;

  -- Lock before writing any subject: simultaneous final submissions cannot miss one another.
  select *
  into v_report
  from public.monthly_reports
  where student_id = p_student and period_start = p_period
  for update;

  if not exists (
    select 1
    from jsonb_array_elements(v_report.required_subjects) item
    where item->>'subject_id' = p_subject::text
  ) then
    raise exception 'Subject is not on this monthly report. Ask an administrator to reconcile the checklist.';
  end if;

  insert into public.subject_performance(
    class_subject_id,
    student_id,
    period_start,
    score,
    note,
    updated_by,
    updated_at,
    submitted_at,
    submitted_by
  )
  values(
    p_subject,
    p_student,
    p_period,
    p_score,
    nullif(btrim(p_note), ''),
    auth.uid(),
    now(),
    case when p_submit then now() end,
    case when p_submit then auth.uid() end
  )
  on conflict(class_subject_id, student_id, period_start) do update set
    score = excluded.score,
    note = excluded.note,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at,
    submitted_at = excluded.submitted_at,
    submitted_by = excluded.submitted_by;

  if p_submit then
    perform private.publish_complete_report(v_report.id);
  end if;
end;
$$;

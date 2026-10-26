-- Cancellation previews include revisions so edits invalidate an earlier review.
create or replace function public.preview_lesson_cancellation(p_lesson uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l public.lessons; c public.classes; replacement record; result jsonb; search_after date;
begin
  l:=private.check_lesson_cancellation(p_lesson);
  if length(btrim(coalesce(p_reason,'')))=0 then raise exception 'Enter a cancellation reason'; end if;
  if l.status='cancelled' then raise exception 'Only lessons that have not been cancelled can be cancelled and replaced'; end if;
  select * into c from public.classes where id=l.class_id;
  if c.status='archived' then raise exception 'Archived cohorts cannot be extended'; end if;
  if l.subject_schedule_slot_id is null then raise exception 'An administrator must add a dated teaching plan before replacing this lesson'; end if;
  -- An open-ended cohort uses its subject's last saved lesson, never a forced end date.
  select coalesce(c.ends_on,greatest(
    (now() at time zone coalesce(source.timezone,'Asia/Dubai'))::date,
    (select max((existing.starts_at at time zone coalesce(slot.timezone,'Asia/Dubai'))::date)
      from public.lessons existing
      left join public.subject_schedule_slots slot on slot.id=existing.subject_schedule_slot_id
      where existing.class_subject_id=l.class_subject_id and existing.status<>'cancelled')
  )) into search_after from public.subject_schedule_slots source where source.id=l.subject_schedule_slot_id;
  select * into replacement from private.next_makeup(l.class_subject_id,search_after);
  if not found then raise exception 'No eligible replacement within three years. Ask an administrator to extend the teaching plan or teacher assignment'; end if;
  result:=jsonb_build_object('lesson_id',l.id,'old_starts_at',l.starts_at,'old_ends_on',c.ends_on,
    'new_ends_on',case when c.ends_on is null then null else replacement.ends_on end,'replacement',to_jsonb(replacement),'reason',btrim(p_reason),'lesson_revision',md5(to_jsonb(l)::text),'cohort_revision',md5(to_jsonb(c)::text));
  return result||jsonb_build_object('token',md5(result::text));
end $$;

-- Attendance cancellation must create one replacement atomically. Rescheduling keeps its existing behavior.
create or replace function public.preview_lesson_change(p_lesson uuid,p_action text,p_reason text,p_new_starts_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l public.lessons; c public.classes; zone text; result jsonb; day date;
begin
  l:=private.check_lesson_cancellation(p_lesson);
  select * into c from public.classes where id=l.class_id;
  if c.course_platform_id is not null then raise exception 'Edit this cohort through the course workspace so its timetable and finances stay synchronized'; end if;
  if c.status<>'active' or l.status='cancelled' then raise exception 'Choose an assigned lesson that has not been cancelled'; end if;
  if p_action is null or p_action not in ('cancel','reschedule') then raise exception 'Choose a lesson action'; end if;
  if length(btrim(coalesce(p_reason,'')))=0 or length(p_reason)>1000 then raise exception 'Enter a reason for the change'; end if;
  if exists(select 1 from public.lessons where makeup_for_lesson_id=l.id and status<>'cancelled') then raise exception 'This lesson already has an active replacement'; end if;
  if p_action='cancel' then
    if p_new_starts_at is not null then raise exception 'Cancellation cannot change the lesson date'; end if;
    -- Reuse the conflict-aware makeup preview, including its save token.
    return public.preview_lesson_cancellation(p_lesson,p_reason) || jsonb_build_object(
      'action','cancel','new_starts_at',null,'timezone',coalesce((select timezone from public.subject_schedule_slots where id=l.subject_schedule_slot_id),'Asia/Dubai'),
      'duration_minutes',l.duration_minutes);
  end if;
  select timezone into zone from public.subject_schedule_slots where id=l.subject_schedule_slot_id;
  zone:=coalesce(zone,'Asia/Dubai');
  if p_action='reschedule' then
    if p_new_starts_at is null or not isfinite(p_new_starts_at) or p_new_starts_at<=now() then raise exception 'Choose a future lesson date and time'; end if;
    if p_new_starts_at=l.starts_at then raise exception 'Choose a different lesson date or time'; end if;
    day:=(p_new_starts_at at time zone zone)::date;
    if day<c.starts_on or (c.ends_on is not null and day>c.ends_on) then raise exception 'Choose a lesson date within the cohort dates'; end if;
    if l.teaching_assignment_id is not null and not exists(select 1 from public.teaching_assignments a
      where a.id=l.teaching_assignment_id and a.status='active' and day>=a.starts_on and (a.ends_on is null or day<=a.ends_on)) then
      raise exception 'Choose a date within the teacher assignment'; end if;
    if exists(select 1 from public.lessons other where other.id<>l.id and other.status<>'cancelled'
      and other.starts_at<p_new_starts_at+make_interval(mins=>l.duration_minutes)
      and other.starts_at+make_interval(mins=>other.duration_minutes)>p_new_starts_at
      and (other.class_id=l.class_id or exists(select 1 from public.lesson_teachers lt
        join public.lesson_teachers ot on ot.teacher_id=lt.teacher_id where lt.lesson_id=l.id and ot.lesson_id=other.id))) then
      raise exception 'This time overlaps another lesson for the cohort or teacher'; end if;
  elsif p_new_starts_at is not null then raise exception 'Cancellation cannot change the lesson date'; end if;
  result:=jsonb_build_object('lesson_id',l.id,'action',p_action,'reason',btrim(p_reason),
    'old_starts_at',l.starts_at,'new_starts_at',p_new_starts_at,'timezone',zone,
    'duration_minutes',l.duration_minutes,'old_status',l.status,
    'lesson_revision',md5(to_jsonb(l)::text),'cohort_revision',md5(to_jsonb(c)::text),
    'teachers',(select coalesce(jsonb_agg(teacher_id order by teacher_id),'[]'::jsonb) from public.lesson_teachers where lesson_id=l.id));
  return result||jsonb_build_object('token',md5(result::text));
end $$;

create or replace function public.save_lesson_change(p_lesson uuid,p_action text,p_reason text,p_new_starts_at timestamptz,p_request_id uuid,p_expected_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l public.lessons; preview jsonb; existing private.lesson_cancellation_audit;
begin
  l:=private.check_lesson_cancellation(p_lesson);
  perform pg_catalog.pg_advisory_xact_lock(684291731);
  perform 1 from public.classes where id=l.class_id for update;
  perform 1 from public.lessons where id=l.id for update;
  if p_action='cancel' then
    if p_new_starts_at is not null then raise exception 'Cancellation cannot change the lesson date'; end if;
    if length(btrim(coalesce(p_reason,'')))=0 or length(p_reason)>1000 then raise exception 'Enter a reason for the change'; end if;
    if exists(select 1 from public.classes where id=l.class_id and course_platform_id is not null) then
      raise exception 'Edit this cohort through the course workspace so its timetable and finances stay synchronized'; end if;
    -- The existing makeup transaction checks assignment, preview freshness and retries.
    return public.cancel_lesson_with_makeup(p_lesson,p_reason,p_request_id,p_expected_token);
  end if;
  select * into existing from private.lesson_cancellation_audit where request_id=p_request_id;
  if found then
    if existing.lesson_id=l.id and existing.reason=btrim(p_reason) and existing.created_by=auth.uid()
      and existing.result->>'action'=p_action and (existing.result->>'new_starts_at')::timestamptz is not distinct from p_new_starts_at then return existing.result; end if;
    raise exception 'This request was already used for a different lesson change';
  end if;
  preview:=public.preview_lesson_change(p_lesson,p_action,p_reason,p_new_starts_at);
  if p_expected_token is distinct from preview->>'token' then raise exception 'The schedule changed. Review a fresh preview before saving'; end if;
  -- Retain the original occurrence anchor so timetable refresh cannot add it again.
  -- Existing billing triggers recalculate eligibility and credit without deleting receipts.
  update public.lessons set starts_at=case when p_action='reschedule' then p_new_starts_at else starts_at end,
    status=case when p_action='cancel' then 'cancelled'::public.lesson_status else status end,
    schedule_previous_status=case when p_action='cancel' then status else schedule_previous_status end,
    schedule_override=true,excluded_by_schedule=false,cancellation_reason=btrim(p_reason)
  where id=l.id;
  insert into private.lesson_cancellation_audit(request_id,lesson_id,created_by,reason,result)
    values(p_request_id,l.id,auth.uid(),btrim(p_reason),preview);
  return preview;
end $$;
revoke all on function public.preview_lesson_change(uuid,text,text,timestamptz),public.save_lesson_change(uuid,text,text,timestamptz,uuid,text) from public,anon;
grant execute on function public.preview_lesson_change(uuid,text,text,timestamptz),public.save_lesson_change(uuid,text,text,timestamptz,uuid,text) to authenticated;

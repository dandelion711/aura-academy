-- Excused attendance waives this student's lesson and returns any allocation to their credit pool.
alter table public.student_lesson_charges add column excused boolean not null default false;
create or replace view public.student_lesson_coverage with (security_invoker = true) as
with charges as (
  select c.*, b.opening_paid_through,
    coalesce((select sum(p.amount) from public.payments p
      where p.student_id = c.student_id and lower(trim(p.currency)) = lower(trim(c.currency))), 0) as total_paid,
    case when c.cancelled or c.excused or (c.starts_at at time zone 'Asia/Dubai')::date <= b.opening_paid_through
      then 0 else c.lesson_price end as charge
  from public.student_lesson_charges c join public.billing_accounts b on b.student_id = c.student_id
), allocated as (
  select *, coalesce(sum(charge) over w, 0) as prior_charges,
    coalesce(bool_or(charge is null) over w, false) as prior_unpriced
  from charges
  window w as (partition by student_id, lower(trim(currency)) order by starts_at, lesson_id
    rows between unbounded preceding and 1 preceding)
)
select student_id, lesson_id, class_id, class_name, title, starts_at, currency, lesson_price,
  case when cancelled then 'cancelled'
    when excused then 'excused'
    when (starts_at at time zone 'Asia/Dubai')::date <= opening_paid_through then 'opening_coverage'
    when charge is null then 'price_not_set'
    when prior_unpriced then 'unpaid'
    when total_paid >= prior_charges + charge then 'paid'
    when total_paid > prior_charges then 'partial' else 'unpaid' end as coverage_status,
  case when cancelled or excused or charge is null or prior_unpriced then 0
    else least(charge, greatest(0, total_paid - prior_charges)) end as amount_paid,
  charge
from allocated;
revoke all on public.student_lesson_coverage from public, anon, authenticated;
grant select on public.student_lesson_coverage to authenticated;

create or replace function private.refresh_student_billing(p_student uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.billing_accounts; coverage_date date;
begin
  select * into b from public.billing_accounts where student_id = p_student for update;
  if not found then return; end if;

  delete from public.student_lesson_charges c where c.student_id = p_student and not exists (
    select 1 from public.class_enrollments e join public.lessons l on l.class_id = e.class_id
    where e.student_id = p_student and l.id = c.lesson_id and l.starts_at >= e.enrolled_at
      and (e.left_at is null or l.starts_at < e.left_at)
      and (e.status = 'active' or e.left_at is not null)
      and not exists (select 1 from private.student_billing_pauses pause
        where pause.student_id = p_student and pause.class_id = e.class_id
          and l.starts_at >= pause.paused_at and l.starts_at < pause.resumed_at)
  );

  insert into public.student_lesson_charges
    (student_id, lesson_id, class_id, class_name, title, starts_at, cancelled, excused, lesson_price, currency)
  select p_student, l.id, l.class_id, cl.name, l.title, l.starts_at, l.status = 'cancelled',
    exists(select 1 from public.attendance a where a.lesson_id = l.id and a.student_id = p_student and a.status = 'excused'),
    case when b.default_lesson_price > 0 then b.discounted_lesson_price end, b.currency
  from public.class_enrollments e join public.lessons l on l.class_id = e.class_id
  join public.classes cl on cl.id = l.class_id
  where e.student_id = p_student and l.starts_at >= e.enrolled_at
    and (e.left_at is null or l.starts_at < e.left_at)
    and (e.status = 'active' or e.left_at is not null)
      and not exists (select 1 from private.student_billing_pauses pause
        where pause.student_id = p_student and pause.class_id = e.class_id
          and l.starts_at >= pause.paused_at and l.starts_at < pause.resumed_at)
  on conflict (student_id, lesson_id) do update set
    class_id = excluded.class_id, class_name = excluded.class_name, title = excluded.title,
    starts_at = excluded.starts_at, cancelled = excluded.cancelled, excused = excluded.excused;

  -- Paid/part-paid and past lessons keep their agreed price. Unpriced lessons can be initialized.
  update public.student_lesson_charges c set
    lesson_price = case when b.default_lesson_price > 0 then b.discounted_lesson_price end,
    currency = b.currency
  from public.student_lesson_coverage v
  where c.student_id = p_student and v.student_id = c.student_id and v.lesson_id = c.lesson_id
    and (c.lesson_price is null or (c.starts_at > now() and (v.coverage_status = 'unpaid'
      or lower(trim(c.currency)) <> lower(trim(b.currency)))))
    and (c.lesson_price is distinct from (case when b.default_lesson_price > 0 then b.discounted_lesson_price end)
      or c.currency is distinct from b.currency);

  -- A date is covered only if ALL lessons on it and all earlier lessons are covered.
  select max((starts_at at time zone 'Asia/Dubai')::date) into coverage_date
  from public.student_lesson_coverage v where student_id = p_student and coverage_status = 'paid'
    and not exists (select 1 from public.student_lesson_coverage u where u.student_id = p_student
      and u.coverage_status in ('unpaid', 'partial', 'price_not_set')
      and (u.starts_at at time zone 'Asia/Dubai')::date <= (v.starts_at at time zone 'Asia/Dubai')::date);
  coverage_date := greatest(b.opening_paid_through, coverage_date);
  update public.billing_accounts set paid_through = coverage_date, updated_at = now()
    where student_id = p_student and paid_through is distinct from coverage_date;
end $$;
revoke all on function private.refresh_student_billing(uuid) from public, anon, authenticated;


create trigger billing_attendance_changed after insert or update or delete on public.attendance
for each row execute function private.billing_source_changed();
do $$ declare student uuid; begin
  for student in select distinct student_id from public.attendance where status = 'excused'
  loop perform private.refresh_student_billing(student); end loop;
end $$;

-- Batch lesson changes refresh each student's billing once, including large cohort date ranges.
drop trigger billing_lessons_changed on public.lessons;
create function private.billing_lesson_batch_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare student uuid;
begin
  if tg_op = 'INSERT' then
    for student in select distinct e.student_id from public.class_enrollments e
      join new_lessons l on l.class_id = e.class_id order by e.student_id
    loop perform private.refresh_student_billing(student); end loop;
  elsif tg_op = 'DELETE' then
    for student in select distinct e.student_id from public.class_enrollments e
      join old_lessons l on l.class_id = e.class_id order by e.student_id
    loop perform private.refresh_student_billing(student); end loop;
  else
    for student in select distinct e.student_id from public.class_enrollments e
      join (select class_id from old_lessons union select class_id from new_lessons) l on l.class_id = e.class_id order by e.student_id
    loop perform private.refresh_student_billing(student); end loop;
  end if;
  return null;
end $$;
revoke all on function private.billing_lesson_batch_changed() from public, anon, authenticated;
create trigger billing_lessons_inserted after insert on public.lessons referencing new table as new_lessons
for each statement execute function private.billing_lesson_batch_changed();
create trigger billing_lessons_updated after update on public.lessons referencing old table as old_lessons new table as new_lessons
for each statement execute function private.billing_lesson_batch_changed();
create trigger billing_lessons_deleted after delete on public.lessons referencing old table as old_lessons
for each statement execute function private.billing_lesson_batch_changed();

alter table public.classes add constraint cohort_date_order check (starts_on is null or ends_on is null or ends_on >= starts_on);
alter table public.lessons add column excluded_by_schedule boolean not null default false;

create function private.sync_cohort_schedule(p_cohort uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare c public.classes; slot public.subject_schedule_slots; first_day date; last_day date;
begin
  select * into c from public.classes where id = p_cohort for update;
  if not found then return; end if;
  for slot in select * from public.subject_schedule_slots where class_id = p_cohort order by id loop
    first_day := coalesce(c.starts_on, (now() at time zone slot.timezone)::date);
    last_day := coalesce(c.ends_on, greatest(first_day, (now() at time zone slot.timezone)::date) + 90);

    -- Keep IDs, attendance, homework and agreed billing prices. Only exclude future occurrences.
    update public.lessons l set status = 'cancelled', excluded_by_schedule = true
    where l.subject_schedule_slot_id = slot.id and l.status = 'scheduled' and l.starts_at > now()
      and ((l.starts_at at time zone slot.timezone)::date < first_day
        or (l.starts_at at time zone slot.timezone)::date > last_day
        or extract(dow from l.starts_at at time zone slot.timezone) <> slot.day_of_week
        or (l.starts_at at time zone slot.timezone)::time <> slot.starts_at);
    update public.lessons l set status = 'scheduled', excluded_by_schedule = false
    where l.subject_schedule_slot_id = slot.id and l.excluded_by_schedule and l.starts_at > now()
      and (l.starts_at at time zone slot.timezone)::date between first_day and last_day
      and extract(dow from l.starts_at at time zone slot.timezone) = slot.day_of_week
      and (l.starts_at at time zone slot.timezone)::time = slot.starts_at;

    update public.lessons l set duration_minutes = slot.duration_minutes,
      teaching_assignment_id = slot.teaching_assignment_id
    where l.subject_schedule_slot_id = slot.id and l.status = 'scheduled' and l.starts_at > now()
      and (l.duration_minutes is distinct from slot.duration_minutes
        or l.teaching_assignment_id is distinct from slot.teaching_assignment_id);

    insert into public.lessons(class_id, class_subject_id, teaching_assignment_id, subject_schedule_slot_id,
      title, focus, starts_at, duration_minutes, status)
    select slot.class_id, slot.class_subject_id, slot.teaching_assignment_id, slot.id,
      s.name, a.focus, ((first_day + days.offset_day) + slot.starts_at) at time zone slot.timezone,
      slot.duration_minutes, 'scheduled'::public.lesson_status
    from generate_series(0, last_day - first_day) as days(offset_day)
    join public.class_subjects cs on cs.id = slot.class_subject_id
    join public.subjects s on s.id = cs.subject_id
    left join public.teaching_assignments a on a.id = slot.teaching_assignment_id
    where extract(dow from first_day + days.offset_day) = slot.day_of_week
    on conflict (subject_schedule_slot_id, starts_at) where subject_schedule_slot_id is not null do nothing;
  end loop;
end $$;
revoke all on function private.sync_cohort_schedule(uuid) from public, anon, authenticated;

-- A trusted private trigger calls the helper; clients can only change authorized cohort/slot rows.
create function private.cohort_dates_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform private.sync_cohort_schedule(new.id); return null; end $$;
revoke all on function private.cohort_dates_changed() from public, anon, authenticated;
create trigger cohort_dates_changed after update of starts_on, ends_on on public.classes
for each row when (old.starts_on is distinct from new.starts_on or old.ends_on is distinct from new.ends_on)
execute function private.cohort_dates_changed();

create or replace function private.generate_lessons_for_subject_schedule_slot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform private.sync_cohort_schedule(new.class_id); return new; end $$;
revoke all on function private.generate_lessons_for_subject_schedule_slot() from public, anon, authenticated;

create function private.check_cohort_dates_permission() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is not null and private.current_user_role() <> 'admin' then
    raise exception 'Only administrators can change cohort dates';
  end if;
  return new;
end $$;
revoke all on function private.check_cohort_dates_permission() from public, anon, authenticated;
create trigger check_cohort_dates_permission before update of starts_on, ends_on on public.classes
for each row when (old.starts_on is distinct from new.starts_on or old.ends_on is distinct from new.ends_on)
execute function private.check_cohort_dates_permission();

create function public.set_cohort_dates(p_cohort uuid, p_starts_on date, p_ends_on date) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if private.current_user_role() is distinct from 'admin' then raise exception 'Only administrators can change cohort dates'; end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception 'Choose a beginning date and an ending date on or after it';
  end if;
  update public.classes set starts_on = p_starts_on, ends_on = p_ends_on, updated_at = now() where id = p_cohort;
  if not found then raise exception 'Cohort not found'; end if;
end $$;
revoke all on function public.set_cohort_dates(uuid,date,date) from public, anon, authenticated;
grant execute on function public.set_cohort_dates(uuid,date,date) to authenticated;

create or replace view public.lesson_attendance_register
with (security_invoker = true)
as
select
  lesson.id as lesson_id,
  lesson.class_id,
  class_record.name as class_name,
  class_record.language,
  class_record.level,
  lesson.title as lesson_title,
  lesson.starts_at,
  lesson.duration_minutes,
  enrollment.student_id,
  student.full_name as student_name,
  attendance.status,
  attendance.note,
  attendance.marked_at,
  lesson.class_subject_id,
  subject.name as subject_name
from public.lessons lesson
join public.classes class_record on class_record.id = lesson.class_id
join public.class_enrollments enrollment
  on enrollment.class_id = lesson.class_id
  and enrollment.status = 'active'
  and enrollment.left_at is null
join public.profiles student on student.id = enrollment.student_id
left join public.class_subjects class_subject on class_subject.id = lesson.class_subject_id
left join public.subjects subject on subject.id = class_subject.subject_id
left join public.attendance attendance
  on attendance.lesson_id = lesson.id
  and attendance.student_id = enrollment.student_id
where lesson.status <> 'cancelled';

revoke all on public.lesson_attendance_register from anon, authenticated;
grant select on public.lesson_attendance_register to authenticated;

create or replace view public.lesson_homework_register
with (security_invoker = true)
as
select
  homework.lesson_id,
  lesson.class_id,
  class_record.name as class_name,
  lesson.class_subject_id,
  subject.name as subject_name,
  lesson.starts_at,
  homework.student_id,
  student.full_name as student_name,
  homework.status,
  homework.note,
  homework.updated_at
from public.lesson_homework homework
join public.lessons lesson on lesson.id = homework.lesson_id
join public.classes class_record on class_record.id = lesson.class_id
join public.profiles student on student.id = homework.student_id
left join public.class_subjects class_subject on class_subject.id = lesson.class_subject_id
left join public.subjects subject on subject.id = class_subject.subject_id
where lesson.status <> 'cancelled';


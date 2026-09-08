-- A teacher's subject assignment identifies the teacher only. Subject names carry the specialty.
create or replace function private.populate_lesson_dependents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.teaching_assignment_id is not null then
    insert into public.lesson_teachers (
      lesson_id,
      teacher_id,
      teaching_assignment_id,
      rate_snapshot,
      currency
    )
    select
      new.id,
      assignment.teacher_id,
      assignment.id,
      coalesce(rate.hourly_rate, 0),
      coalesce(rate.currency, assignment.currency)
    from public.teaching_assignments assignment
    left join public.cohort_teacher_payment_rates rate
      on rate.class_id = new.class_id
      and rate.teacher_id = assignment.teacher_id
    where assignment.id = new.teaching_assignment_id
      and assignment.teacher_id is not null
    on conflict (lesson_id, teacher_id) do update set
      teaching_assignment_id = excluded.teaching_assignment_id,
      rate_snapshot = excluded.rate_snapshot,
      currency = excluded.currency;
  end if;

  insert into public.lesson_homework (lesson_id, student_id)
  select new.id, enrollment.student_id
  from public.class_enrollments enrollment
  where enrollment.class_id = new.class_id
    and enrollment.status = 'active'
    and enrollment.left_at is null
  on conflict (lesson_id, student_id) do nothing;

  return new;
end;
$$;

revoke execute on function private.populate_lesson_dependents()
from public, anon, authenticated;

-- A newer dated scheduler may already be installed. Never replace it with the legacy generator.
do $migration$
begin
  if to_regclass('public.schedule_changes') is null then
    execute $legacy$
create or replace function private.sync_cohort_schedule(p_cohort uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare c public.classes; slot public.subject_schedule_slots; first_day date; last_day date;
begin
  select * into c from public.classes where id = p_cohort for update;
  if not found then return; end if;
  for slot in select * from public.subject_schedule_slots where class_id = p_cohort order by id loop
    first_day := coalesce(c.starts_on, (now() at time zone slot.timezone)::date);
    last_day := coalesce(c.ends_on, greatest(first_day, (now() at time zone slot.timezone)::date) + 90);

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
      subject.name, null, ((first_day + days.offset_day) + slot.starts_at) at time zone slot.timezone,
      slot.duration_minutes, 'scheduled'::public.lesson_status
    from generate_series(0, last_day - first_day) as days(offset_day)
    join public.class_subjects class_subject on class_subject.id = slot.class_subject_id
    join public.subjects subject on subject.id = class_subject.subject_id
    where extract(dow from first_day + days.offset_day) = slot.day_of_week
    on conflict (subject_schedule_slot_id, starts_at) where subject_schedule_slot_id is not null do nothing;
  end loop;
end;
$$;
$legacy$;
  end if;
end;
$migration$;

revoke all on function private.sync_cohort_schedule(uuid)
from public, anon, authenticated;

alter table public.lesson_teachers
  drop column role;

alter table public.teaching_assignments
  drop column role,
  drop column focus;

drop type public.teaching_role;

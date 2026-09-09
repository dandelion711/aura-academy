-- Cohort membership in the portal represents registration for the full cohort.
-- Keep the effective dates used by student billing and teacher payroll aligned
-- with the cohort beginning instead of the date the administrator entered them.
create function public.set_class_student_membership(p_class uuid,p_student uuid,p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
declare cohort_start timestamptz;
begin
  if private.current_user_role() is distinct from 'admin' then
    raise exception 'Only administrators can change cohort membership';
  end if;
  select (c.starts_on::timestamp at time zone 'Asia/Dubai') into cohort_start
  from public.classes c where c.id=p_class;
  if not found then raise exception 'Cohort not found'; end if;
  if not exists(select 1 from public.profiles p where p.id=p_student and p.role='student') then
    raise exception 'Student not found';
  end if;
  if p_active then
    insert into public.class_enrollments(class_id,student_id,enrolled_at,status,left_at)
    values(p_class,p_student,coalesce(cohort_start,now()),'active',null)
    on conflict(class_id,student_id) do update set status='active',left_at=null;
  else
    update public.class_enrollments set status='paused',left_at=now()
    where class_id=p_class and student_id=p_student;
  end if;
end $$;
revoke all on function public.set_class_student_membership(uuid,uuid,boolean) from public,anon;
grant execute on function public.set_class_student_membership(uuid,uuid,boolean) to authenticated;

-- Directly-created assignments (including older clients) inherit the cohort's
-- start date when no explicit effective date was supplied.
create function private.align_teaching_assignment_with_cohort() returns trigger
language plpgsql security definer set search_path='' as $$
declare cohort_start date;
begin
  select c.starts_on into cohort_start from public.class_subjects cs
  join public.classes c on c.id=cs.class_id where cs.id=new.class_subject_id;
  if cohort_start is not null and new.starts_on=current_date then
    new.starts_on:=least(new.starts_on,cohort_start);
  end if;
  return new;
end $$;
revoke all on function private.align_teaching_assignment_with_cohort() from public,anon,authenticated;
create trigger align_teaching_assignment_with_cohort
before insert on public.teaching_assignments for each row
execute function private.align_teaching_assignment_with_cohort();

-- Moving a cohort beginning earlier must move its implicit financial boundaries
-- too. The normal lesson triggers then rebuild student allocation and payroll.
create or replace function private.cohort_dates_changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.starts_on is not null and new.starts_on is distinct from old.starts_on then
    update public.class_enrollments e set
      enrolled_at=least(e.enrolled_at,new.starts_on::timestamp at time zone 'Asia/Dubai')
    where e.class_id=new.id and e.status='active' and e.left_at is null;
    update public.teaching_assignments a set starts_on=least(a.starts_on,new.starts_on),updated_at=now()
    from public.class_subjects cs
    where cs.id=a.class_subject_id and cs.class_id=new.id and a.status='active';
  end if;
  perform private.sync_cohort_schedule(new.id);
  return null;
end $$;
revoke all on function private.cohort_dates_changed() from public,anon,authenticated;

-- Repair registrations and assignments created before this migration. This is
-- deliberately limited to currently active memberships; pause/leave history is
-- retained exactly as recorded.
update public.class_enrollments e set
  enrolled_at=least(e.enrolled_at,c.starts_on::timestamp at time zone 'Asia/Dubai')
from public.classes c
where c.id=e.class_id and c.starts_on is not null and e.status='active' and e.left_at is null
  and e.enrolled_at>c.starts_on::timestamp at time zone 'Asia/Dubai';

update public.teaching_assignments a set starts_on=c.starts_on,updated_at=now()
from public.class_subjects cs join public.classes c on c.id=cs.class_id
where cs.id=a.class_subject_id and c.starts_on is not null and a.status='active'
  and a.starts_on>c.starts_on;

-- Historical schedules generated before an assignment was backdated can have a
-- null lesson assignment. Reconnect those occurrences using the dated schedule
-- settings that applied on the occurrence date.
with candidates as (
  select l.id,case when cfg.settings is null then s.teaching_assignment_id
    else nullif(cfg.settings->>'teaching_assignment_id','')::uuid end as assignment_id
  from public.lessons l join public.subject_schedule_slots s on s.id=l.subject_schedule_slot_id
  left join lateral (
    select ch.settings from public.schedule_changes ch
    where ch.slot_id=s.id and ch.settings->>'kind' is distinct from 'exception'
      and l.occurrence_on>=ch.effective_from
      and (ch.effective_until is null or l.occurrence_on<ch.effective_until)
    order by ch.revision desc limit 1
  ) cfg on true
  where l.teaching_assignment_id is null and not l.schedule_override and l.occurrence_on is not null
), valid_candidates as (
  select candidate.id,candidate.assignment_id from candidates candidate
  join public.lessons l on l.id=candidate.id
  join public.teaching_assignments a on a.id=candidate.assignment_id
  where l.occurrence_on>=a.starts_on and (a.ends_on is null or l.occurrence_on<=a.ends_on)
)
update public.lessons l set teaching_assignment_id=candidate.assignment_id
from valid_candidates candidate where l.id=candidate.id;

-- Also fill any missing payroll rows for lessons that already had an assignment.
insert into public.lesson_teachers(lesson_id,teacher_id,teaching_assignment_id,rate_snapshot,currency)
select l.id,a.teacher_id,a.id,coalesce(r.hourly_rate,0),coalesce(r.currency,a.currency)
from public.lessons l join public.teaching_assignments a on a.id=l.teaching_assignment_id
left join public.cohort_teacher_payment_rates r on r.class_id=l.class_id and r.teacher_id=a.teacher_id
where a.teacher_id is not null
on conflict(lesson_id,teacher_id) do nothing;

do $$ declare student uuid; begin
  for student in select student_id from public.billing_accounts order by student_id loop
    perform private.refresh_student_billing(student);
  end loop;
end $$;

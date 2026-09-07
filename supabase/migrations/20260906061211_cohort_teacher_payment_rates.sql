create table public.cohort_teacher_payment_rates (
  class_id uuid not null,
  teacher_id uuid not null,
  hourly_rate numeric(10,2) not null default 0 check (hourly_rate >= 0),
  currency text not null default 'USD',
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (class_id, teacher_id),
  foreign key (class_id, teacher_id)
    references public.class_teachers(class_id, teacher_id) on delete cascade
);

comment on table public.cohort_teacher_payment_rates is
'The hourly payment rate for one teacher in one cohort, shared by every scheduled class they teach in that cohort.';
comment on column public.teaching_assignments.hourly_rate is
'Deprecated compatibility field. Use cohort_teacher_payment_rates.hourly_rate for payroll.';

insert into public.cohort_teacher_payment_rates (class_id, teacher_id, hourly_rate, currency)
select
  membership.class_id,
  membership.teacher_id,
  coalesce(
    max(assignment.hourly_rate) filter (where assignment.role = 'lead'),
    max(assignment.hourly_rate),
    0
  ),
  coalesce(
    max(assignment.currency) filter (where assignment.role = 'lead'),
    max(assignment.currency),
    'USD'
  )
from public.class_teachers membership
left join public.class_subjects class_subject
  on class_subject.class_id = membership.class_id
left join public.teaching_assignments assignment
  on assignment.class_subject_id = class_subject.id
  and assignment.teacher_id = membership.teacher_id
  and assignment.status = 'active'
where membership.status = 'active' and membership.left_at is null
group by membership.class_id, membership.teacher_id
on conflict (class_id, teacher_id) do nothing;

create index cohort_teacher_payment_rates_teacher_id_idx
on public.cohort_teacher_payment_rates(teacher_id);

alter table public.cohort_teacher_payment_rates enable row level security;
revoke all on public.cohort_teacher_payment_rates from anon, authenticated;
grant select, insert, update, delete on public.cohort_teacher_payment_rates to authenticated;

create policy "cohort_teacher_rates_select_own_or_admin"
on public.cohort_teacher_payment_rates for select to authenticated
using (teacher_id = (select auth.uid()) or private.current_user_role() = 'admin');

create policy "cohort_teacher_rates_insert_admin"
on public.cohort_teacher_payment_rates for insert to authenticated
with check (private.current_user_role() = 'admin');

create policy "cohort_teacher_rates_update_admin"
on public.cohort_teacher_payment_rates for update to authenticated
using (private.current_user_role() = 'admin')
with check (private.current_user_role() = 'admin');

create policy "cohort_teacher_rates_delete_admin"
on public.cohort_teacher_payment_rates for delete to authenticated
using (private.current_user_role() = 'admin');

create or replace function private.stamp_cohort_teacher_payment_rate()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function private.stamp_cohort_teacher_payment_rate()
from public, anon, authenticated;

create trigger stamp_cohort_teacher_payment_rate
before insert or update on public.cohort_teacher_payment_rates
for each row execute procedure private.stamp_cohort_teacher_payment_rate();

create or replace function private.ensure_cohort_teacher_payment_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'active' and new.left_at is null then
    insert into public.cohort_teacher_payment_rates (class_id, teacher_id)
    values (new.class_id, new.teacher_id)
    on conflict (class_id, teacher_id) do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function private.ensure_cohort_teacher_payment_rate()
from public, anon, authenticated;

create trigger ensure_cohort_teacher_payment_rate
after insert or update of status, left_at on public.class_teachers
for each row execute procedure private.ensure_cohort_teacher_payment_rate();

create or replace function private.refresh_future_lesson_teacher_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.lesson_teachers lesson_teacher
  set rate_snapshot = new.hourly_rate,
      currency = new.currency
  from public.lessons lesson
  where lesson.id = lesson_teacher.lesson_id
    and lesson.class_id = new.class_id
    and lesson_teacher.teacher_id = new.teacher_id
    and lesson.status = 'scheduled'
    and lesson.starts_at > now();
  return new;
end;
$$;

revoke execute on function private.refresh_future_lesson_teacher_rate()
from public, anon, authenticated;

create trigger refresh_future_lesson_teacher_rate
after insert or update of hourly_rate, currency on public.cohort_teacher_payment_rates
for each row execute procedure private.refresh_future_lesson_teacher_rate();

update public.lesson_teachers lesson_teacher
set rate_snapshot = rate.hourly_rate,
    currency = rate.currency
from public.lessons lesson,
     public.cohort_teacher_payment_rates rate
where lesson.id = lesson_teacher.lesson_id
  and rate.class_id = lesson.class_id
  and rate.teacher_id = lesson_teacher.teacher_id
  and lesson.status = 'scheduled'
  and lesson.starts_at > now();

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
      role,
      rate_snapshot,
      currency
    )
    select
      new.id,
      assignment.teacher_id,
      assignment.id,
      assignment.role,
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
      role = excluded.role,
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

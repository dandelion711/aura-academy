create type public.cohort_status as enum ('draft', 'active', 'archived');
create type public.subject_status as enum ('active', 'archived');
create type public.teaching_role as enum ('lead', 'support');
create type public.teaching_assignment_status as enum ('active', 'inactive');
create type public.lesson_status as enum ('scheduled', 'completed', 'cancelled');
create type public.homework_completion_status as enum (
  'completed',
  'incomplete',
  'poor',
  'not_assigned'
);
create type public.announcement_audience as enum ('students', 'staff');

alter table public.classes
add column term text,
add column status public.cohort_status not null default 'active',
add column timezone text not null default 'Asia/Dubai';

update public.classes
set status = case when is_active then 'active'::public.cohort_status else 'archived'::public.cohort_status end;

alter table public.classes alter column status set default 'draft';

comment on table public.classes is
'A class is a cohort container. Students, teachers, subjects, and schedules are attached separately.';
comment on column public.classes.teacher_id is
'Deprecated compatibility field. Teaching responsibility is stored in teaching_assignments.';
comment on column public.classes.schedule_label is
'Deprecated compatibility field. Schedules are stored in subject_schedule_slots.';

alter table public.class_enrollments
add column left_at timestamptz;

alter table public.class_teachers
add column status public.user_status not null default 'active',
add column left_at timestamptz;

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) > 0),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index subjects_name_unique_idx on public.subjects (lower(name));

create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  color text not null default '#74a9d8',
  status public.subject_status not null default 'active',
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (class_id, subject_id),
  unique (id, class_id)
);

create table public.teaching_assignments (
  id uuid primary key default gen_random_uuid(),
  class_subject_id uuid not null references public.class_subjects(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  role public.teaching_role not null default 'lead',
  focus text,
  hourly_rate numeric(10,2) not null default 0 check (hourly_rate >= 0),
  currency text not null default 'USD',
  status public.teaching_assignment_status not null default 'active',
  starts_on date not null default current_date,
  ends_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, class_subject_id),
  check (ends_on is null or ends_on >= starts_on)
);

create unique index teaching_assignments_active_teacher_idx
on public.teaching_assignments(class_subject_id, teacher_id)
where status = 'active';

create table public.subject_schedule_slots (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  class_subject_id uuid not null,
  teaching_assignment_id uuid,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  starts_at time not null,
  duration_minutes integer not null default 60 check (duration_minutes between 15 and 480),
  timezone text not null default 'Asia/Dubai',
  created_at timestamptz not null default now(),
  foreign key (class_subject_id, class_id)
    references public.class_subjects(id, class_id) on delete cascade,
  foreign key (teaching_assignment_id, class_subject_id)
    references public.teaching_assignments(id, class_subject_id) on delete restrict,
  unique (class_subject_id, day_of_week, starts_at)
);

insert into public.subjects (name)
select distinct btrim(language || ' ' || level || ' Core')
from public.classes
on conflict do nothing;

insert into public.class_subjects (class_id, subject_id, color)
select class_record.id, subject.id, class_record.color
from public.classes class_record
join public.subjects subject
  on lower(subject.name) = lower(btrim(class_record.language || ' ' || class_record.level || ' Core'))
on conflict (class_id, subject_id) do nothing;

insert into public.teaching_assignments (
  class_subject_id,
  teacher_id,
  role,
  focus,
  status
)
select
  class_subject.id,
  membership.teacher_id,
  case when membership.is_primary then 'lead'::public.teaching_role else 'support'::public.teaching_role end,
  coalesce(nullif(btrim(profile.specialty), ''), subject.name),
  'active'::public.teaching_assignment_status
from public.class_teachers membership
join public.class_subjects class_subject on class_subject.class_id = membership.class_id
join public.subjects subject on subject.id = class_subject.subject_id
join public.profiles profile on profile.id = membership.teacher_id
on conflict do nothing;

insert into public.subject_schedule_slots (
  class_id,
  class_subject_id,
  teaching_assignment_id,
  day_of_week,
  starts_at,
  duration_minutes,
  timezone
)
select
  schedule.class_id,
  class_subject.id,
  assignment.id,
  schedule.day_of_week,
  schedule.starts_at,
  schedule.duration_minutes,
  schedule.timezone
from public.class_schedule_slots schedule
join lateral (
  select id
  from public.class_subjects
  where class_id = schedule.class_id and status = 'active'
  order by created_at
  limit 1
) class_subject on true
left join lateral (
  select id
  from public.teaching_assignments
  where class_subject_id = class_subject.id and status = 'active'
  order by case when role = 'lead' then 0 else 1 end, created_at
  limit 1
) assignment on true
on conflict (class_subject_id, day_of_week, starts_at) do nothing;

alter table public.lessons
add column class_subject_id uuid references public.class_subjects(id) on delete restrict,
add column teaching_assignment_id uuid references public.teaching_assignments(id) on delete restrict,
add column subject_schedule_slot_id uuid references public.subject_schedule_slots(id) on delete set null,
add column status public.lesson_status not null default 'scheduled';

update public.lessons lesson
set class_subject_id = (
  select id
  from public.class_subjects
  where class_id = lesson.class_id and status = 'active'
  order by created_at
  limit 1
);

update public.lessons lesson
set teaching_assignment_id = (
  select id
  from public.teaching_assignments
  where class_subject_id = lesson.class_subject_id and status = 'active'
  order by case when role = 'lead' then 0 else 1 end, created_at
  limit 1
)
where lesson.class_subject_id is not null;

update public.lessons lesson
set subject_schedule_slot_id = subject_schedule.id
from public.class_schedule_slots legacy_schedule
join public.subject_schedule_slots subject_schedule
  on subject_schedule.class_id = legacy_schedule.class_id
  and subject_schedule.day_of_week = legacy_schedule.day_of_week
  and subject_schedule.starts_at = legacy_schedule.starts_at
where lesson.schedule_slot_id = legacy_schedule.id;

update public.lessons
set status = 'completed'
where starts_at + make_interval(mins => duration_minutes) <= now();

create unique index lessons_subject_schedule_start_idx
on public.lessons(subject_schedule_slot_id, starts_at)
where subject_schedule_slot_id is not null;

create table public.lesson_teachers (
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  teaching_assignment_id uuid references public.teaching_assignments(id) on delete set null,
  role public.teaching_role not null default 'lead',
  rate_snapshot numeric(10,2) not null default 0 check (rate_snapshot >= 0),
  currency text not null default 'USD',
  created_at timestamptz not null default now(),
  primary key (lesson_id, teacher_id)
);

create table public.teacher_payment_profiles (
  teacher_id uuid primary key references public.profiles(id) on delete cascade,
  next_pay_date date,
  status text not null default 'active' check (status in ('active', 'on_hold')),
  currency text not null default 'USD',
  updated_at timestamptz not null default now()
);

insert into public.lesson_teachers (
  lesson_id,
  teacher_id,
  teaching_assignment_id,
  role,
  rate_snapshot,
  currency
)
select
  lesson.id,
  assignment.teacher_id,
  assignment.id,
  assignment.role,
  assignment.hourly_rate,
  assignment.currency
from public.lessons lesson
join public.teaching_assignments assignment on assignment.id = lesson.teaching_assignment_id
on conflict (lesson_id, teacher_id) do nothing;

create table public.lesson_homework (
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete restrict,
  status public.homework_completion_status not null default 'completed',
  note text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (lesson_id, student_id)
);

insert into public.lesson_homework (lesson_id, student_id)
select lesson.id, enrollment.student_id
from public.lessons lesson
join public.class_enrollments enrollment
  on enrollment.class_id = lesson.class_id
  and enrollment.status = 'active'
on conflict (lesson_id, student_id) do nothing;

create table public.subject_performance (
  class_subject_id uuid not null references public.class_subjects(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete restrict,
  period_start date not null,
  score numeric(5,2) not null check (score between 0 and 100),
  note text,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  updated_at timestamptz not null default now(),
  primary key (class_subject_id, student_id, period_start)
);

insert into public.subject_performance (
  class_subject_id,
  student_id,
  period_start,
  score,
  note,
  updated_by,
  updated_at
)
select
  class_subject.id,
  classwork.student_id,
  classwork.month,
  classwork.score,
  classwork.note,
  classwork.updated_by,
  classwork.updated_at
from public.monthly_classwork classwork
join lateral (
  select id
  from public.class_subjects
  where class_id = classwork.class_id and status = 'active'
  order by created_at
  limit 1
) class_subject on true
on conflict (class_subject_id, student_id, period_start) do nothing;

alter table public.billing_accounts
add column default_lesson_price numeric(10,2),
add column discounted_lesson_price numeric(10,2);

update public.billing_accounts
set
  default_lesson_price = price_per_lesson,
  discounted_lesson_price = round(price_per_lesson * (1 - discount_percent / 100), 2);

alter table public.billing_accounts
alter column default_lesson_price set default 0,
alter column default_lesson_price set not null,
alter column discounted_lesson_price set default 0,
alter column discounted_lesson_price set not null,
add constraint billing_discounted_price_valid
  check (discounted_lesson_price between 0 and default_lesson_price);

alter table public.billing_accounts
drop column discount_percent;

alter table public.billing_accounts
add column discount_percent numeric(5,2)
generated always as (
  case
    when default_lesson_price <= 0 then 0
    else least(100, greatest(0, ceil((1 - discounted_lesson_price / default_lesson_price) * 100)))
  end
) stored;

comment on column public.billing_accounts.price_per_lesson is
'Deprecated compatibility field. Use default_lesson_price and discounted_lesson_price.';

alter table public.announcements
add column audience public.announcement_audience not null default 'students',
add column class_subject_id uuid references public.class_subjects(id) on delete set null;

create index class_subjects_class_id_idx on public.class_subjects(class_id);
create index teaching_assignments_teacher_id_idx on public.teaching_assignments(teacher_id);
create index teaching_assignments_class_subject_id_idx on public.teaching_assignments(class_subject_id);
create index subject_schedule_slots_class_id_idx on public.subject_schedule_slots(class_id);
create index subject_schedule_slots_subject_id_idx on public.subject_schedule_slots(class_subject_id);
create index lessons_class_subject_id_idx on public.lessons(class_subject_id);
create index lessons_subject_schedule_slot_id_idx on public.lessons(subject_schedule_slot_id);
create index lesson_teachers_teacher_id_idx on public.lesson_teachers(teacher_id);
create index lesson_homework_student_id_idx on public.lesson_homework(student_id);
create index subject_performance_student_id_idx on public.subject_performance(student_id);

create or replace function private.enforce_cohort_activation_readiness()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    if not exists (
      select 1 from public.class_enrollments
      where class_id = new.id and status = 'active' and left_at is null
    ) then
      raise exception 'Add at least one student before activating this cohort';
    end if;
    if not exists (
      select 1 from public.class_teachers
      where class_id = new.id and status = 'active' and left_at is null
    ) then
      raise exception 'Add at least one teacher before activating this cohort';
    end if;
    if not exists (
      select 1
      from public.class_subjects class_subject
      join public.teaching_assignments assignment
        on assignment.class_subject_id = class_subject.id
        and assignment.status = 'active'
      join public.subject_schedule_slots schedule
        on schedule.class_subject_id = class_subject.id
      where class_subject.class_id = new.id and class_subject.status = 'active'
    ) then
      raise exception 'Add a subject with a teacher and schedule before activating this cohort';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function private.enforce_cohort_activation_readiness()
from public, anon, authenticated;

create trigger enforce_cohort_activation_readiness
before update of status on public.classes
for each row execute procedure private.enforce_cohort_activation_readiness();

create or replace function private.is_teacher_of_class(target_class_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    private.current_user_role() = 'admin'
    or exists (
      select 1
      from public.class_teachers membership
      where membership.class_id = target_class_id
        and membership.teacher_id = (select auth.uid())
        and membership.status = 'active'
        and membership.left_at is null
    )
  )
$$;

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
      and membership.left_at is null
      and class_record.status = 'active'
  )
$$;

create or replace function private.is_teacher_of_subject(target_class_subject_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    private.current_user_role() = 'admin'
    or exists (
      select 1
      from public.teaching_assignments assignment
      join public.class_subjects class_subject on class_subject.id = assignment.class_subject_id
      join public.class_teachers membership
        on membership.class_id = class_subject.class_id
        and membership.teacher_id = assignment.teacher_id
      where assignment.class_subject_id = target_class_subject_id
        and assignment.teacher_id = (select auth.uid())
        and assignment.status = 'active'
        and membership.status = 'active'
        and membership.left_at is null
    )
  )
$$;

create or replace function private.can_view_student(target_student_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    target_student_id = (select auth.uid())
    or private.current_user_role() = 'admin'
    or exists (
      select 1
      from public.class_enrollments enrollment
      where enrollment.student_id = target_student_id
        and enrollment.status = 'active'
        and enrollment.left_at is null
        and private.is_teacher_of_class(enrollment.class_id)
    )
  )
$$;

create or replace function private.can_manage_student(target_student_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    private.current_user_role() = 'admin'
    or exists (
      select 1
      from public.class_enrollments enrollment
      where enrollment.student_id = target_student_id
        and enrollment.status = 'active'
        and enrollment.left_at is null
        and private.is_teacher_of_class(enrollment.class_id)
    )
  )
$$;

create or replace function private.can_record_attendance(
  target_lesson_id uuid,
  target_student_id uuid
)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.lessons lesson
    join public.class_enrollments enrollment
      on enrollment.class_id = lesson.class_id
      and enrollment.student_id = target_student_id
      and enrollment.status = 'active'
      and enrollment.left_at is null
    where lesson.id = target_lesson_id
      and (
        private.current_user_role() = 'admin'
        or private.is_teacher_of_subject(lesson.class_subject_id)
      )
  )
$$;

grant execute on function private.is_teacher_of_subject(uuid) to authenticated;
grant execute on function private.can_view_student(uuid) to authenticated;

drop policy if exists "profiles_select_authorized" on public.profiles;
create policy "profiles_select_authorized" on public.profiles for select to authenticated
using (private.can_view_student(id));

drop policy if exists "profiles_update_authorized" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles for update to authenticated
using (id = (select auth.uid()) or private.current_user_role() = 'admin')
with check (id = (select auth.uid()) or private.current_user_role() = 'admin');

drop policy if exists "classes_insert_staff" on public.classes;
drop policy if exists "classes_update_staff" on public.classes;
drop policy if exists "classes_delete_staff" on public.classes;
create policy "classes_insert_admin" on public.classes for insert to authenticated
with check (private.current_user_role() = 'admin');
create policy "classes_update_admin" on public.classes for update to authenticated
using (private.current_user_role() = 'admin')
with check (private.current_user_role() = 'admin');
create policy "classes_delete_admin" on public.classes for delete to authenticated
using (private.current_user_role() = 'admin');

drop policy if exists "enrollments_insert_staff" on public.class_enrollments;
drop policy if exists "enrollments_update_staff" on public.class_enrollments;
drop policy if exists "enrollments_delete_staff" on public.class_enrollments;
create policy "enrollments_insert_admin" on public.class_enrollments for insert to authenticated
with check (private.current_user_role() = 'admin');
create policy "enrollments_update_admin" on public.class_enrollments for update to authenticated
using (private.current_user_role() = 'admin')
with check (private.current_user_role() = 'admin');
create policy "enrollments_delete_admin" on public.class_enrollments for delete to authenticated
using (private.current_user_role() = 'admin');

drop policy if exists "class_teachers_insert_lead_or_admin" on public.class_teachers;
drop policy if exists "class_teachers_update_lead_or_admin" on public.class_teachers;
drop policy if exists "class_teachers_delete_lead_or_admin" on public.class_teachers;
create policy "class_teachers_insert_admin" on public.class_teachers for insert to authenticated
with check (private.current_user_role() = 'admin');
create policy "class_teachers_update_admin" on public.class_teachers for update to authenticated
using (private.current_user_role() = 'admin')
with check (private.current_user_role() = 'admin');
create policy "class_teachers_delete_admin" on public.class_teachers for delete to authenticated
using (private.current_user_role() = 'admin');

drop policy if exists "lessons_insert_staff" on public.lessons;
drop policy if exists "lessons_update_staff" on public.lessons;
drop policy if exists "lessons_delete_staff" on public.lessons;
create policy "lessons_insert_subject_staff" on public.lessons for insert to authenticated
with check (
  private.current_user_role() = 'admin'
  or private.is_teacher_of_subject(class_subject_id)
);
create policy "lessons_update_subject_staff" on public.lessons for update to authenticated
using (private.current_user_role() = 'admin' or private.is_teacher_of_subject(class_subject_id))
with check (private.current_user_role() = 'admin' or private.is_teacher_of_subject(class_subject_id));
create policy "lessons_delete_admin" on public.lessons for delete to authenticated
using (private.current_user_role() = 'admin');

drop policy if exists "billing_insert_staff" on public.billing_accounts;
drop policy if exists "billing_update_staff" on public.billing_accounts;
drop policy if exists "billing_select_authorized" on public.billing_accounts;
create policy "billing_select_self_or_admin" on public.billing_accounts for select to authenticated
using (student_id = (select auth.uid()) or private.current_user_role() = 'admin');
create policy "billing_insert_admin" on public.billing_accounts for insert to authenticated
with check (private.current_user_role() = 'admin');
create policy "billing_update_admin" on public.billing_accounts for update to authenticated
using (private.current_user_role() = 'admin')
with check (private.current_user_role() = 'admin');

drop policy if exists "payments_insert_staff" on public.payments;
drop policy if exists "payments_select_authorized" on public.payments;
create policy "payments_select_self_or_admin" on public.payments for select to authenticated
using (student_id = (select auth.uid()) or private.current_user_role() = 'admin');
create policy "payments_insert_admin" on public.payments for insert to authenticated
with check (private.current_user_role() = 'admin');

drop policy if exists "announcements_select_members" on public.announcements;
drop policy if exists "announcements_insert_staff" on public.announcements;
create policy "announcements_select_audience" on public.announcements for select to authenticated
using (
  private.current_user_role() = 'admin'
  or author_id = (select auth.uid())
  or (
    private.current_user_role() = 'teacher'
    and audience in ('students', 'staff')
    and (class_id is null or private.is_teacher_of_class(class_id))
  )
  or (
    private.current_user_role() = 'student'
    and audience = 'students'
    and (class_id is null or private.is_student_in_class(class_id))
  )
);
create policy "announcements_insert_by_role" on public.announcements for insert to authenticated
with check (
  author_id = (select auth.uid())
  and (
    private.current_user_role() = 'admin'
    or (
      private.current_user_role() = 'teacher'
      and audience = 'students'
      and (class_id is null or private.is_teacher_of_class(class_id))
    )
  )
);

alter table public.subjects enable row level security;
alter table public.class_subjects enable row level security;
alter table public.teaching_assignments enable row level security;
alter table public.subject_schedule_slots enable row level security;
alter table public.lesson_teachers enable row level security;
alter table public.teacher_payment_profiles enable row level security;
alter table public.lesson_homework enable row level security;
alter table public.subject_performance enable row level security;

revoke all on public.subjects, public.class_subjects, public.teaching_assignments,
  public.subject_schedule_slots, public.lesson_teachers, public.lesson_homework,
  public.subject_performance, public.teacher_payment_profiles from anon, authenticated;

grant select on public.subjects, public.class_subjects, public.teaching_assignments,
  public.subject_schedule_slots, public.lesson_teachers, public.lesson_homework,
  public.subject_performance, public.teacher_payment_profiles to authenticated;
grant insert, update, delete on public.subjects, public.class_subjects,
  public.teaching_assignments, public.subject_schedule_slots, public.lesson_homework,
  public.subject_performance, public.teacher_payment_profiles to authenticated;

create policy "subjects_select_authenticated" on public.subjects for select to authenticated using (true);
create policy "subjects_insert_admin" on public.subjects for insert to authenticated
with check (private.current_user_role() = 'admin');
create policy "subjects_update_admin" on public.subjects for update to authenticated
using (private.current_user_role() = 'admin') with check (private.current_user_role() = 'admin');
create policy "subjects_delete_admin" on public.subjects for delete to authenticated
using (private.current_user_role() = 'admin');

create policy "class_subjects_select_members" on public.class_subjects for select to authenticated
using (private.is_teacher_of_class(class_id) or private.is_student_in_class(class_id));
create policy "class_subjects_insert_admin" on public.class_subjects for insert to authenticated
with check (private.current_user_role() = 'admin');
create policy "class_subjects_update_admin" on public.class_subjects for update to authenticated
using (private.current_user_role() = 'admin') with check (private.current_user_role() = 'admin');
create policy "class_subjects_delete_admin" on public.class_subjects for delete to authenticated
using (private.current_user_role() = 'admin');

create policy "teaching_assignments_select_staff" on public.teaching_assignments for select to authenticated
using (private.current_user_role() = 'admin' or teacher_id = (select auth.uid()));
create policy "teaching_assignments_insert_admin" on public.teaching_assignments for insert to authenticated
with check (private.current_user_role() = 'admin');
create policy "teaching_assignments_update_admin" on public.teaching_assignments for update to authenticated
using (private.current_user_role() = 'admin') with check (private.current_user_role() = 'admin');
create policy "teaching_assignments_delete_admin" on public.teaching_assignments for delete to authenticated
using (private.current_user_role() = 'admin');

create policy "subject_schedule_select_members" on public.subject_schedule_slots for select to authenticated
using (private.is_teacher_of_class(class_id) or private.is_student_in_class(class_id));
create policy "subject_schedule_insert_admin" on public.subject_schedule_slots for insert to authenticated
with check (private.current_user_role() = 'admin');
create policy "subject_schedule_update_admin" on public.subject_schedule_slots for update to authenticated
using (private.current_user_role() = 'admin') with check (private.current_user_role() = 'admin');
create policy "subject_schedule_delete_admin" on public.subject_schedule_slots for delete to authenticated
using (private.current_user_role() = 'admin');

create policy "lesson_teachers_select_own_or_admin" on public.lesson_teachers for select to authenticated
using (teacher_id = (select auth.uid()) or private.current_user_role() = 'admin');

create policy "teacher_payment_profiles_select_own_or_admin"
on public.teacher_payment_profiles for select to authenticated
using (teacher_id = (select auth.uid()) or private.current_user_role() = 'admin');
create policy "teacher_payment_profiles_insert_admin"
on public.teacher_payment_profiles for insert to authenticated
with check (private.current_user_role() = 'admin');
create policy "teacher_payment_profiles_update_admin"
on public.teacher_payment_profiles for update to authenticated
using (private.current_user_role() = 'admin')
with check (private.current_user_role() = 'admin');
create policy "teacher_payment_profiles_delete_admin"
on public.teacher_payment_profiles for delete to authenticated
using (private.current_user_role() = 'admin');

create policy "lesson_homework_select_authorized" on public.lesson_homework for select to authenticated
using (
  student_id = (select auth.uid())
  or private.current_user_role() = 'admin'
  or exists (
    select 1 from public.lessons lesson
    where lesson.id = lesson_id and private.is_teacher_of_subject(lesson.class_subject_id)
  )
);
create policy "lesson_homework_insert_staff" on public.lesson_homework for insert to authenticated
with check (
  private.current_user_role() = 'admin'
  or exists (
    select 1 from public.lessons lesson
    where lesson.id = lesson_id and private.is_teacher_of_subject(lesson.class_subject_id)
  )
);
create policy "lesson_homework_update_staff" on public.lesson_homework for update to authenticated
using (
  private.current_user_role() = 'admin'
  or exists (
    select 1 from public.lessons lesson
    where lesson.id = lesson_id and private.is_teacher_of_subject(lesson.class_subject_id)
  )
)
with check (
  private.current_user_role() = 'admin'
  or exists (
    select 1 from public.lessons lesson
    where lesson.id = lesson_id and private.is_teacher_of_subject(lesson.class_subject_id)
  )
);
create policy "lesson_homework_delete_admin" on public.lesson_homework for delete to authenticated
using (private.current_user_role() = 'admin');

create policy "subject_performance_select_authorized" on public.subject_performance for select to authenticated
using (
  student_id = (select auth.uid())
  or private.current_user_role() = 'admin'
  or private.is_teacher_of_subject(class_subject_id)
);
create policy "subject_performance_insert_staff" on public.subject_performance for insert to authenticated
with check (
  updated_by = (select auth.uid())
  and (private.current_user_role() = 'admin' or private.is_teacher_of_subject(class_subject_id))
);
create policy "subject_performance_update_staff" on public.subject_performance for update to authenticated
using (private.current_user_role() = 'admin' or private.is_teacher_of_subject(class_subject_id))
with check (
  updated_by = (select auth.uid())
  and (private.current_user_role() = 'admin' or private.is_teacher_of_subject(class_subject_id))
);
create policy "subject_performance_delete_admin" on public.subject_performance for delete to authenticated
using (private.current_user_role() = 'admin');

create or replace function private.enforce_teacher_is_class_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.class_subjects class_subject
    join public.class_teachers membership
      on membership.class_id = class_subject.class_id
      and membership.teacher_id = new.teacher_id
    where class_subject.id = new.class_subject_id
      and membership.status = 'active'
      and membership.left_at is null
  ) then
    raise exception 'Teacher must be an active member of the cohort before subject assignment';
  end if;
  return new;
end;
$$;

revoke execute on function private.enforce_teacher_is_class_member()
from public, anon, authenticated;

create trigger enforce_teacher_membership_before_assignment
before insert or update of class_subject_id, teacher_id, status
on public.teaching_assignments
for each row
when (new.status = 'active')
execute procedure private.enforce_teacher_is_class_member();

create or replace function private.end_assignments_after_teacher_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'active' or new.left_at is not null then
    update public.teaching_assignments assignment
    set status = 'inactive', ends_on = coalesce(assignment.ends_on, current_date), updated_at = now()
    from public.class_subjects class_subject
    where class_subject.id = assignment.class_subject_id
      and class_subject.class_id = new.class_id
      and assignment.teacher_id = new.teacher_id
      and assignment.status = 'active';
  end if;
  return new;
end;
$$;

revoke execute on function private.end_assignments_after_teacher_membership()
from public, anon, authenticated;

create trigger end_assignments_after_teacher_membership
after update of status, left_at on public.class_teachers
for each row execute procedure private.end_assignments_after_teacher_membership();

create or replace function private.generate_lessons_for_subject_schedule_slot()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.lessons
  where subject_schedule_slot_id = new.id
    and starts_at >= now();

  insert into public.lessons (
    class_id,
    class_subject_id,
    teaching_assignment_id,
    subject_schedule_slot_id,
    title,
    focus,
    starts_at,
    duration_minutes,
    status
  )
  select
    new.class_id,
    new.class_subject_id,
    new.teaching_assignment_id,
    new.id,
    subject.name,
    assignment.focus,
    (occurrence.day::date + new.starts_at) at time zone new.timezone,
    new.duration_minutes,
    'scheduled'::public.lesson_status
  from public.classes class_record
  join public.class_subjects class_subject on class_subject.id = new.class_subject_id
  join public.subjects subject on subject.id = class_subject.subject_id
  left join public.teaching_assignments assignment on assignment.id = new.teaching_assignment_id
  cross join lateral generate_series(
    greatest(current_date, coalesce(class_record.starts_on, current_date)),
    least(current_date + 90, coalesce(class_record.ends_on, current_date + 90)),
    interval '1 day'
  ) as occurrence(day)
  where class_record.id = new.class_id
    and extract(dow from occurrence.day)::smallint = new.day_of_week
  on conflict (subject_schedule_slot_id, starts_at)
  where subject_schedule_slot_id is not null
  do update set
    teaching_assignment_id = excluded.teaching_assignment_id,
    title = excluded.title,
    focus = excluded.focus,
    duration_minutes = excluded.duration_minutes;

  return new;
end;
$$;

revoke execute on function private.generate_lessons_for_subject_schedule_slot()
from public, anon, authenticated;

create trigger generate_lessons_after_subject_schedule_change
after insert or update of day_of_week, starts_at, duration_minutes, timezone, teaching_assignment_id
on public.subject_schedule_slots
for each row execute procedure private.generate_lessons_for_subject_schedule_slot();

create or replace function private.remove_future_lessons_for_subject_schedule_slot()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.lessons
  where subject_schedule_slot_id = old.id
    and starts_at >= now();
  return old;
end;
$$;

revoke execute on function private.remove_future_lessons_for_subject_schedule_slot()
from public, anon, authenticated;

create trigger remove_future_lessons_before_subject_schedule_delete
before delete on public.subject_schedule_slots
for each row execute procedure private.remove_future_lessons_for_subject_schedule_slot();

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
    select new.id, teacher_id, id, role, hourly_rate, currency
    from public.teaching_assignments
    where id = new.teaching_assignment_id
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

create trigger populate_lesson_dependents_after_insert
after insert or update of teaching_assignment_id on public.lessons
for each row execute procedure private.populate_lesson_dependents();

create or replace function private.populate_homework_for_enrollment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'active' and new.left_at is null then
    insert into public.lesson_homework (lesson_id, student_id)
    select lesson.id, new.student_id
    from public.lessons lesson
    where lesson.class_id = new.class_id
    on conflict (lesson_id, student_id) do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function private.populate_homework_for_enrollment()
from public, anon, authenticated;

create trigger populate_homework_after_enrollment
after insert or update of status, left_at on public.class_enrollments
for each row execute procedure private.populate_homework_for_enrollment();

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
where lesson.starts_at + make_interval(mins => lesson.duration_minutes) <= now();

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
left join public.subjects subject on subject.id = class_subject.subject_id;

revoke all on public.lesson_homework_register from anon, authenticated;
grant select on public.lesson_homework_register to authenticated;

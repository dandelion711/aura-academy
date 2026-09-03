create table public.class_teachers (
  class_id uuid not null references public.classes(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  is_primary boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (class_id, teacher_id)
);

insert into public.class_teachers (class_id, teacher_id, is_primary)
select id, teacher_id, true
from public.classes
where teacher_id is not null
on conflict (class_id, teacher_id) do nothing;

create table public.class_schedule_slots (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  starts_at time not null,
  duration_minutes integer not null default 60 check (duration_minutes between 15 and 480),
  timezone text not null default 'Asia/Dubai',
  created_at timestamptz not null default now(),
  unique (class_id, day_of_week, starts_at)
);

alter table public.lessons
add column schedule_slot_id uuid references public.class_schedule_slots(id) on delete set null;

create table public.monthly_classwork (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  month date not null check (month = date_trunc('month', month)::date),
  score numeric(5,2) not null check (score between 0 and 100),
  note text,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  updated_at timestamptz not null default now(),
  primary key (class_id, student_id, month)
);

create index class_teachers_teacher_id_idx on public.class_teachers(teacher_id);
create index class_schedule_slots_class_id_idx on public.class_schedule_slots(class_id);
create unique index lessons_schedule_slot_start_idx
on public.lessons(schedule_slot_id, starts_at)
where schedule_slot_id is not null;
create index monthly_classwork_student_id_idx on public.monthly_classwork(student_id);
create index monthly_classwork_month_idx on public.monthly_classwork(month);

alter table public.class_teachers enable row level security;
alter table public.class_schedule_slots enable row level security;
alter table public.monthly_classwork enable row level security;

revoke all on public.class_teachers, public.class_schedule_slots, public.monthly_classwork
from anon, authenticated;
grant select, insert, update, delete
on public.class_teachers, public.class_schedule_slots, public.monthly_classwork
to authenticated;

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
      select 1 from public.classes
      where id = target_class_id and teacher_id = (select auth.uid())
    )
    or exists (
      select 1 from public.class_teachers
      where class_id = target_class_id and teacher_id = (select auth.uid())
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
    where lesson.id = target_lesson_id
      and enrollment.student_id = target_student_id
      and private.is_teacher_of_class(lesson.class_id)
  )
$$;

drop policy if exists "classes_select_members" on public.classes;
create policy "classes_select_members" on public.classes for select to authenticated
using (private.is_teacher_of_class(id) or private.is_student_in_class(id));

create policy "class_teachers_select_members"
on public.class_teachers for select to authenticated
using (teacher_id = (select auth.uid()) or private.is_teacher_of_class(class_id));

create policy "class_teachers_insert_lead_or_admin"
on public.class_teachers for insert to authenticated
with check (
  private.current_user_role() = 'admin'
  or exists (
    select 1 from public.classes
    where id = class_id and teacher_id = (select auth.uid())
  )
);

create policy "class_teachers_update_lead_or_admin"
on public.class_teachers for update to authenticated
using (
  private.current_user_role() = 'admin'
  or exists (
    select 1 from public.classes
    where id = class_id and teacher_id = (select auth.uid())
  )
)
with check (
  private.current_user_role() = 'admin'
  or exists (
    select 1 from public.classes
    where id = class_id and teacher_id = (select auth.uid())
  )
);

create policy "class_teachers_delete_lead_or_admin"
on public.class_teachers for delete to authenticated
using (
  private.current_user_role() = 'admin'
  or exists (
    select 1 from public.classes
    where id = class_id and teacher_id = (select auth.uid())
  )
);

create policy "schedule_slots_select_members"
on public.class_schedule_slots for select to authenticated
using (private.is_teacher_of_class(class_id) or private.is_student_in_class(class_id));

create policy "schedule_slots_insert_staff"
on public.class_schedule_slots for insert to authenticated
with check (private.is_teacher_of_class(class_id));

create policy "schedule_slots_update_staff"
on public.class_schedule_slots for update to authenticated
using (private.is_teacher_of_class(class_id))
with check (private.is_teacher_of_class(class_id));

create policy "schedule_slots_delete_staff"
on public.class_schedule_slots for delete to authenticated
using (private.is_teacher_of_class(class_id));

create or replace function private.generate_upcoming_lessons_for_schedule_slot()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.lessons
  where schedule_slot_id = new.id
    and starts_at >= now();

  insert into public.lessons (
    class_id,
    schedule_slot_id,
    title,
    focus,
    starts_at,
    duration_minutes
  )
  select
    c.id,
    new.id,
    c.name || ' lesson',
    'Scheduled lesson',
    (occurrence.day::date + new.starts_at) at time zone new.timezone,
    new.duration_minutes
  from public.classes c
  cross join lateral generate_series(
    greatest(current_date, coalesce(c.starts_on, current_date)),
    least(current_date + 90, coalesce(c.ends_on, current_date + 90)),
    interval '1 day'
  ) as occurrence(day)
  where c.id = new.class_id
    and extract(dow from occurrence.day)::smallint = new.day_of_week
  on conflict (schedule_slot_id, starts_at)
  where schedule_slot_id is not null
  do update set
    title = excluded.title,
    duration_minutes = excluded.duration_minutes;

  return new;
end;
$$;

revoke execute on function private.generate_upcoming_lessons_for_schedule_slot()
from public, anon, authenticated;

create trigger generate_upcoming_lessons_after_schedule_change
after insert or update of day_of_week, starts_at, duration_minutes, timezone
on public.class_schedule_slots
for each row execute procedure private.generate_upcoming_lessons_for_schedule_slot();

create or replace function private.remove_future_lessons_for_schedule_slot()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.lessons
  where schedule_slot_id = old.id
    and starts_at >= now();
  return old;
end;
$$;

revoke execute on function private.remove_future_lessons_for_schedule_slot()
from public, anon, authenticated;

create trigger remove_future_lessons_before_schedule_delete
before delete on public.class_schedule_slots
for each row execute procedure private.remove_future_lessons_for_schedule_slot();

create policy "monthly_classwork_select_authorized"
on public.monthly_classwork for select to authenticated
using (
  student_id = (select auth.uid())
  or (private.can_manage_student(student_id) and private.is_teacher_of_class(class_id))
);

create policy "monthly_classwork_insert_staff"
on public.monthly_classwork for insert to authenticated
with check (
  private.can_manage_student(student_id)
  and private.is_teacher_of_class(class_id)
  and updated_by = (select auth.uid())
);

create policy "monthly_classwork_update_staff"
on public.monthly_classwork for update to authenticated
using (private.can_manage_student(student_id) and private.is_teacher_of_class(class_id))
with check (
  private.can_manage_student(student_id)
  and private.is_teacher_of_class(class_id)
  and updated_by = (select auth.uid())
);

create policy "monthly_classwork_delete_staff"
on public.monthly_classwork for delete to authenticated
using (private.can_manage_student(student_id) and private.is_teacher_of_class(class_id));

create or replace view public.lesson_attendance_register
with (security_invoker = true)
as
select
  lesson.id as lesson_id,
  lesson.class_id,
  c.name as class_name,
  c.language,
  c.level,
  lesson.title as lesson_title,
  lesson.starts_at,
  lesson.duration_minutes,
  enrollment.student_id,
  student.full_name as student_name,
  attendance.status,
  attendance.note,
  attendance.marked_at
from public.lessons lesson
join public.classes c on c.id = lesson.class_id
join public.class_enrollments enrollment
  on enrollment.class_id = lesson.class_id
  and enrollment.status = 'active'
join public.profiles student on student.id = enrollment.student_id
left join public.attendance attendance
  on attendance.lesson_id = lesson.id
  and attendance.student_id = enrollment.student_id
where lesson.starts_at + make_interval(mins => lesson.duration_minutes) <= now();

revoke all on public.lesson_attendance_register from anon, authenticated;
grant select on public.lesson_attendance_register to authenticated;

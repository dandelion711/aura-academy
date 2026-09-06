-- Auth user deletion cascades through profiles. Keep shared teaching content and
-- audit records where possible, while removing account-owned student and payroll data.

alter table public.assignments
alter column created_by drop not null,
drop constraint assignments_created_by_fkey,
add constraint assignments_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.announcements
alter column author_id drop not null,
drop constraint announcements_author_id_fkey,
add constraint announcements_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;

alter table public.monthly_classwork
alter column updated_by drop not null,
drop constraint monthly_classwork_updated_by_fkey,
add constraint monthly_classwork_updated_by_fkey
  foreign key (updated_by) references public.profiles(id) on delete set null;

alter table public.teaching_assignments
alter column teacher_id drop not null,
drop constraint teaching_assignments_teacher_id_fkey,
add constraint teaching_assignments_teacher_id_fkey
  foreign key (teacher_id) references public.profiles(id) on delete set null;

alter table public.lesson_teachers
drop constraint lesson_teachers_teacher_id_fkey,
add constraint lesson_teachers_teacher_id_fkey
  foreign key (teacher_id) references public.profiles(id) on delete cascade;

alter table public.lesson_homework
drop constraint lesson_homework_student_id_fkey,
add constraint lesson_homework_student_id_fkey
  foreign key (student_id) references public.profiles(id) on delete cascade;

alter table public.subject_performance
alter column updated_by drop not null,
drop constraint subject_performance_student_id_fkey,
drop constraint subject_performance_updated_by_fkey,
add constraint subject_performance_student_id_fkey
  foreign key (student_id) references public.profiles(id) on delete cascade,
add constraint subject_performance_updated_by_fkey
  foreign key (updated_by) references public.profiles(id) on delete set null;

create or replace function private.enforce_teacher_is_class_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.teacher_id is null then
    new.status := 'inactive';
    new.ends_on := coalesce(new.ends_on, current_date);
    new.updated_at := now();
    return new;
  end if;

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

-- Managed enrollment end dates bound participation; they do not revoke access
-- to a student's learning history. The security-invoker homework view joins
-- classes, lessons and subjects, so each join needs the same read permission.
-- Keep active membership separate: announcements and other operational checks
-- still use private.is_student_in_class().
create function private.can_read_managed_cohort_history(p_class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join private.course_platform_records e
      on e.kind = 'enrollments' and e.student_id = p.id
    join public.classes c on c.course_platform_id = e.course_id
    where p.id = (select auth.uid())
      and p.role = 'student' and p.status = 'active'
      and c.id = p_class and c.status <> 'draft'
  );
$$;
revoke all on function private.can_read_managed_cohort_history(uuid) from public, anon, authenticated;
grant execute on function private.can_read_managed_cohort_history(uuid) to authenticated;

alter policy classes_select_members on public.classes
using (
  private.is_teacher_of_class(id) or private.is_student_in_class(id)
  or private.can_read_managed_cohort_history(id)
);
alter policy class_subjects_select_members on public.class_subjects
using (
  private.is_teacher_of_class(class_id) or private.is_student_in_class(class_id)
  or private.can_read_managed_cohort_history(class_id)
);
alter policy lessons_select_members on public.lessons
using (
  private.is_teacher_of_class(class_id) or private.is_student_in_class(class_id)
  or private.can_read_managed_cohort_history(class_id)
);

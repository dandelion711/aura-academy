-- Keep the existing membership and bounded-history rules as the authority.
-- Evaluate them once per cohort/subject, then reuse their IDs for every row
-- in the joined register. Each SELECT starts fresh; nothing persists in JWTs
-- or across requests, so reassignment and enrollment changes remain immediate.
create function private.readable_cohort_ids()
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return array[]::uuid[]; end if;
  return array(
    select cohort.id from public.classes cohort
    where private.is_teacher_of_class(cohort.id)
       or private.is_student_in_class(cohort.id)
       or private.can_read_managed_cohort_history(cohort.id)
  );
end;
$$;
revoke all on function private.readable_cohort_ids() from public,anon,authenticated;
grant execute on function private.readable_cohort_ids() to authenticated;

create function private.homework_staff_subject_ids()
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return array[]::uuid[]; end if;
  return array(
    select subject.id from public.class_subjects subject
    where private.is_teacher_of_subject(subject.id)
  );
end;
$$;
revoke all on function private.homework_staff_subject_ids() from public,anon,authenticated;
grant execute on function private.homework_staff_subject_ids() to authenticated;

alter policy classes_select_members on public.classes
  using (id=any((select private.readable_cohort_ids())::uuid[]));
alter policy class_subjects_select_members on public.class_subjects
  using (class_id=any((select private.readable_cohort_ids())::uuid[]));
alter policy lessons_select_members on public.lessons
  using (class_id=any((select private.readable_cohort_ids())::uuid[]));

alter policy lesson_homework_select_authorized on public.lesson_homework
  using (
    student_id=(select auth.uid())
    or (select private.current_user_role())='admin'
    or lesson_id in (
      select lesson.id from public.lessons lesson
      where lesson.class_subject_id=any((select private.homework_staff_subject_ids())::uuid[])
    )
  );

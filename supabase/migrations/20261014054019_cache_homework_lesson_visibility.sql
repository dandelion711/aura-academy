-- The existing row helper checks the same authoritative session assignments
-- hundreds of times in a joined homework read. Materialize the caller's scope
-- once per statement instead. This is a private RLS helper, not a public RPC.
create function private.course_visible_lesson_ids()
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer uuid := (select auth.uid());
  viewer_role public.user_role;
begin
  if viewer is null then return array[]::uuid[]; end if;
  select role into viewer_role from public.profiles where id=viewer and status='active';
  return array(
    select lesson.id
    from public.lessons lesson
    join public.classes cohort on cohort.id=lesson.class_id
    where cohort.course_platform_id is null
      or viewer_role='admin'
      or viewer_role='teacher' and lesson.id in (
        select private.course_platform_uuid(record.id)
        from private.course_platform_records record
        where record.kind='sessions' and record.data->'teachers' ? viewer::text
      )
      or viewer_role='student' and cohort.course_platform_id in (
        select enrollment.course_id from private.course_platform_records enrollment
        where enrollment.kind='enrollments' and enrollment.student_id=viewer
      )
  );
end;
$$;
revoke all on function private.course_visible_lesson_ids() from public,anon,authenticated;
grant execute on function private.course_visible_lesson_ids() to authenticated;

alter policy course_lesson_scope on public.lessons
  using (id=any((select private.course_visible_lesson_ids())::uuid[]));
-- Keep the original row helper for WITH CHECK on writes. Only the read scope
-- changes its evaluation strategy; membership, profile and subject policies stay.
alter policy course_homework_scope on public.lesson_homework
  using (lesson_id=any((select private.course_visible_lesson_ids())::uuid[]));

-- The teacher branch is independent of the candidate homework row. A hashed
-- subplan can read eligible lessons once rather than run a correlated lookup
-- for each student's homework. The same lesson RLS and subject helper apply.
alter policy lesson_homework_select_authorized on public.lesson_homework
  using (
    student_id=(select auth.uid())
    or (select private.current_user_role())='admin'
    or lesson_id in (
      select lesson.id from public.lessons lesson
      where private.is_teacher_of_subject(lesson.class_subject_id)
    )
  );

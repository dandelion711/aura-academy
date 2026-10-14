-- Return one JSON value so PostgREST's row cap does not split the register into
-- requests that repeat all permission checks. The existing security-invoker
-- view remains the sole source of visible homework; no policy is bypassed.
create function public.staff_homework_history()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare result jsonb;
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status = 'active' and role in ('admin','teacher')
  ) then
    raise exception 'An active staff account is required' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(to_jsonb(homework) order by homework.starts_at desc, homework.lesson_id, homework.student_id),'[]'::jsonb)
  into result
  from (
    select lesson_id,class_id,class_name,class_subject_id,subject_name,starts_at,student_id,student_name,status
    from public.lesson_homework_register
  ) homework;
  return result;
end;
$$;

revoke all on function public.staff_homework_history() from public,anon,authenticated;
grant execute on function public.staff_homework_history() to authenticated;

-- Admin RLS already authorizes the underlying membership write, so the public
-- RPC does not need SECURITY DEFINER privileges.
create or replace function public.set_class_student_membership(p_class uuid,p_student uuid,p_active boolean)
returns void language plpgsql security invoker set search_path='' as $$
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

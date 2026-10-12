-- A creator can finish initial setup in the atomic creation batch. Subsequent
-- cohort edits require an explicit manager assignment made by an admin.
create table private.teacher_created_students (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.teacher_created_students enable row level security;
revoke all on private.teacher_created_students from public, anon, authenticated;
grant select, insert on private.teacher_created_students to service_role;
grant select on private.course_platform_records to service_role;
create index teacher_created_students_teacher_idx on private.teacher_created_students(teacher_id);

create function public.record_teacher_created_student(p_teacher uuid,p_student uuid) returns void
language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.profiles where id=p_teacher and role='teacher' and status='active')
    or not exists(select 1 from public.profiles where id=p_student and role='student' and status='active')
  then raise exception 'active_teacher_and_student_required' using errcode='42501'; end if;
  insert into private.teacher_created_students(teacher_id,student_id) values(p_teacher,p_student);
end $$;
revoke all on function public.record_teacher_created_student(uuid,uuid) from public,anon,authenticated;
grant execute on function public.record_teacher_created_student(uuid,uuid) to service_role;

create or replace function private.teacher_cohort_command_allowed(p_actor uuid,p_command jsonb,p_audit jsonb) returns boolean
language plpgsql stable set search_path='' as $$
declare d jsonb:=p_command->'data'; operation text:=p_command->>'type'; cid text:=p_command->>'courseId';
  c jsonb; prior jsonb; fresh boolean; allowed boolean; today text;
begin
  if operation='course.create' then
    return private.teacher_command_fields(d,array['id','name','languageCode','start','end','endRule','target','timezone','subjects','dueDays','payExcusedStudents'])
      and not exists(select 1 from private.course_platform_records where kind='courses' and id=coalesce(d->>'id',p_command->>'id'));
  end if;
  select data into c from private.course_platform_records where kind='courses' and id=cid;
  fresh:=exists(select 1 from jsonb_array_elements(p_audit) a where a->>'actor'=p_actor::text
    and a->'command'->>'type'='course.create'
    and coalesce(a->'command'->'data'->>'id',a->'command'->>'id')=cid
    and not exists(select 1 from private.course_platform_records r where r.kind='audit' and r.id=a->>'id'));
  allowed:=fresh or coalesce(c->'managerIds','[]'::jsonb) ? p_actor::text;
  if operation like 'session.%' then
    if not exists(select 1 from private.course_platform_records r where r.kind='sessions' and r.course_id=cid
      and r.id=d->>'id' and r.data->'teachers' ? p_actor::text) then return false; end if;
    if d ? 'historical' and d->'historical'<>'true'::jsonb then return false; end if;
    if operation='session.attendance' then
      return private.teacher_command_fields(d,array['id','studentId','status','charge','historical'])
        and (not d ? 'charge' or (d->>'charge')::boolean=(d->>'status'<>'excused'));
    elsif operation in ('session.cancel','session.cancel_replace') then
      return private.teacher_command_fields(d,array['id','historical']);
    elsif operation='session.reschedule' then
      return private.teacher_command_fields(d,array['id','date','time','historical']);
    end if;
    return false;
  end if;
  if not coalesce(allowed,false) then return false; end if;
  if operation='course.edit' then return private.teacher_command_fields(d,array['name','level','color']); end if;
  if operation='course.status' then
    return private.teacher_command_fields(d,array['status']) and d->>'status'='active'
      and (fresh or c->>'status'='draft');
  end if;
  if operation in ('tuition.set','receipt.record','rate.set') then
    if not fresh then return false; end if;
    if operation='tuition.set' then
      return private.teacher_command_fields(d,array['from','until','amount','currency','basis','units','studentId','discountedAmount'])
        and (d->>'studentId' is null or exists(select 1 from jsonb_array_elements(p_audit) a where
          a->>'actor'=p_actor::text and a->'command'->>'type'='enrollment.set' and a->'command'->>'courseId'=cid
          and a->'command'->'data'->>'studentId'=d->>'studentId'));
    elsif operation='rate.set' then
      return private.teacher_command_fields(d,array['teacherId','from','until','amount','currency','basis']) and d->>'teacherId'=p_actor::text;
    else
      return private.teacher_command_fields(d,array['studentId','amount','currency','date','reference','payer','status'])
        and d->>'status'='settled' and length(btrim(coalesce(d->>'reference','')))>0
        and exists(select 1 from jsonb_array_elements(p_audit) a where a->>'actor'=p_actor::text
          and a->'command'->>'type'='enrollment.set' and a->'command'->>'courseId'=cid
          and a->'command'->'data'->>'studentId'=d->>'studentId');
    end if;
  end if;
  if c->>'status'='archived' then return false; end if;
  if operation='enrollment.set' then
    return private.teacher_command_fields(d,array['studentId','from','until'])
      and exists(select 1 from public.profiles where id=(d->>'studentId')::uuid and role='student' and status='active');
  end if;
  if operation='enrollment.end' then
    return private.teacher_command_fields(d,array['id','until']) and exists(
      select 1 from private.course_platform_records where kind='enrollments' and course_id=cid and id=d->>'id');
  end if;
  if operation='plan.set' then
    if not private.teacher_command_fields(d,array['series','subjectId','from','until','days','time','minutes','every','anchor','timezone','teachers','resourceId']) then return false; end if;
    select data into prior from private.course_platform_records where kind='plans' and data->>'series'=d->>'series' and not coalesce((data->>'temporary')::boolean,false)
      order by case when data->>'from'<=d->>'from' and (data->>'until' is null or d->>'from'<data->>'until') then 0 else 1 end,data->>'from' desc limit 1;
    if prior is not null then
      return not coalesce((prior->>'paused')::boolean,false) and prior->>'courseId'=cid and prior->'teachers'=d->'teachers'
        and prior->>'subjectId'=d->>'subjectId' and prior->>'resourceId' is not distinct from d->>'resourceId';
    end if;
    return d->'teachers'=jsonb_build_array(p_actor::text) and d->>'resourceId' is null
      and not exists(select 1 from private.course_platform_records where kind='plans' and data->>'series'=d->>'series');
  end if;
  return false;
end $$;

create or replace function public.issue_student_login_link(p_actor uuid, p_student uuid, p_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_now timestamptz := clock_timestamp(); v_id uuid; v_expires timestamptz;
begin
  perform 1 from public.profiles where id = p_actor and role in ('admin','teacher') and status = 'active' for update;
  if not found then raise exception 'admin_required' using errcode = '42501'; end if;
  if exists(select 1 from public.profiles where id=p_actor and role='teacher') and not (
    exists(select 1 from private.teacher_created_students where teacher_id=p_actor and student_id=p_student)
    or exists(select 1 from private.course_platform_records e
      join private.course_platform_records c on c.kind='courses' and c.id=e.course_id
      where e.kind='enrollments' and e.data->>'studentId'=p_student::text
        and (e.data->>'until' is null or e.data->>'until'>current_date::text)
        and coalesce(c.data->'managerIds','[]'::jsonb) ? p_actor::text)
  ) then raise exception 'admin_required' using errcode='42501'; end if;
  perform 1 from public.profiles where id = p_student and role = 'student' and status = 'active' for update;
  if not found then raise exception 'student_unavailable' using errcode = '22023'; end if;
  if (select count(*) from private.student_login_links where issued_by = p_actor and created_at > v_now - interval '1 hour') >= 100 then
    raise exception 'issuance_rate_limited' using errcode = 'P0001';
  end if;
  update private.student_login_links set revoked_at = v_now
    where student_id = p_student and consumed_at is null and revoked_at is null;
  insert into private.student_login_links(token_hash, student_id, issued_by, created_at, expires_at)
    values(p_hash, p_student, p_actor, v_now, v_now + interval '168 hours')
    returning id, expires_at into v_id, v_expires;
  return jsonb_build_object('id', v_id, 'expires_at', v_expires);
end $$;


create or replace function public.revoke_student_login_link(p_actor uuid, p_id uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if not exists(select 1 from public.profiles where id = p_actor and role in ('admin','teacher') and status = 'active') then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  update private.student_login_links set revoked_at = clock_timestamp()
    where id = p_id and consumed_at is null and revoked_at is null
      and (issued_by=p_actor or exists(select 1 from public.profiles where id=p_actor and role='admin'));
  return found;
end $$;

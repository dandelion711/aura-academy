-- Management is an explicit administrative grant. Teaching never grants management.
update private.course_platform_records set data=data||'{"managerIds":[]}'::jsonb
  where kind='courses' and not data ? 'managerIds';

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
  allowed:=fresh or c->>'createdBy'=p_actor::text or coalesce(c->'managerIds','[]'::jsonb) ? p_actor::text;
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
      and (fresh or c->>'createdBy'=p_actor::text and c->>'status'='draft');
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
revoke all on function private.teacher_cohort_command_allowed(uuid,jsonb,jsonb) from public,anon,authenticated;

-- Retain the existing trusted edge-service boundary and optimistic save lock.
do $$ declare definition text; begin
  select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
  definition:=replace(definition,'  if current_revision<>p_expected', $guard$
  if exists(select 1 from public.profiles where id=p_actor and role='teacher') and (
    exists(select 1 from private.course_platform_records r join jsonb_array_elements(p_state->'courses') c on c->>'id'=r.id
      where r.kind='courses' and coalesce(r.data->'managerIds','[]'::jsonb) is distinct from coalesce(c->'managerIds','[]'::jsonb))
    or exists(select 1 from jsonb_array_elements(p_state->'courses') c where not exists(select 1 from private.course_platform_records r where r.kind='courses' and r.id=c->>'id')
      and coalesce(c->'managerIds','[]'::jsonb)<>'[]'::jsonb)
  ) then raise exception 'Administrator access required to assign cohort managers'; end if;
  if exists(select 1 from jsonb_array_elements(p_state->'courses') c where c ? 'managerIds' and jsonb_typeof(c->'managerIds')<>'array') then
    raise exception 'Choose distinct teacher accounts to manage this cohort'; end if;
  if exists(select 1 from jsonb_array_elements(p_state->'audit') a where a->'command'->>'type'='course.managers'
    and not exists(select 1 from private.course_platform_records r where r.kind='audit' and r.id=a->>'id')
    and exists(select 1 from jsonb_array_elements_text(a->'command'->'data'->'teacherIds') tid where not exists(
      select 1 from public.profiles where id::text=tid and role='teacher' and status='active')))
    then raise exception 'Choose active teacher accounts as cohort managers'; end if;
  if current_revision<>p_expected$guard$);
  execute definition;
end $$;

-- Only actual teaching membership is projected into class_teachers.
create or replace function private.sync_course_teacher_membership(p_state jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare previous_flag text;
begin
  previous_flag:=current_setting('aura.course_projection',true);
  perform set_config('aura.course_projection','on',true);
  delete from public.class_teachers ct using public.classes c where c.id=ct.class_id and c.course_platform_id is not null
    and not exists(select 1 from jsonb_array_elements(p_state->'plans') p where p->>'courseId'=c.course_platform_id and p->'teachers' ? ct.teacher_id::text)
    and not exists(select 1 from jsonb_array_elements(p_state->'sessions') l where l->>'courseId'=c.course_platform_id and l->'teachers' ? ct.teacher_id::text);
  insert into public.class_teachers(class_id,teacher_id)
  select private.course_platform_uuid(plan->>'courseId'),p.id from jsonb_array_elements(p_state->'plans') plan
    cross join lateral jsonb_array_elements_text(plan->'teachers') t
    join public.profiles p on p.id::text=t and p.role='teacher'
  on conflict(class_id,teacher_id) do nothing;
  perform set_config('aura.course_projection',coalesce(previous_flag,''),true);
end $$;
revoke all on function private.sync_course_teacher_membership(jsonb) from public,anon,authenticated;

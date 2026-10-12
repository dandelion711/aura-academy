-- The edge engine evaluates reviewed commands. Persistence independently checks
-- the active actor, the command allowlist, and authoritative cohort membership.
create function private.teacher_command_fields(p_data jsonb,p_fields text[]) returns boolean
language sql immutable set search_path='' as $$
  select jsonb_typeof(p_data)='object' and not exists(
    select 1 from jsonb_object_keys(p_data) k where not k=any(p_fields));
$$;
revoke all on function private.teacher_command_fields(jsonb,text[]) from public,anon,authenticated;

-- Backfill creator provenance from immutable audit history.
update private.course_platform_records c set data=c.data||jsonb_build_object('createdBy',a.data->>'actor')
from private.course_platform_records a where c.kind='courses' and a.kind='audit'
  and a.data->'command'->>'type'='course.create'
  and coalesce(a.data->'command'->'data'->>'id',a.data->'command'->>'id')=c.id
  and c.data->>'createdBy' is null;

create function private.teacher_cohort_command_allowed(p_actor uuid,p_command jsonb,p_audit jsonb) returns boolean
language plpgsql stable set search_path='' as $$
declare d jsonb:=p_command->'data'; operation text:=p_command->>'type'; cid text:=p_command->>'courseId';
  c jsonb; prior jsonb; fresh boolean; allowed boolean; today text;
begin
  if operation='course.create' then
    return private.teacher_command_fields(d,array['id','name','languageCode','start','end','endRule','target','timezone','subjects','dueDays','payExcusedStudents'])
      and coalesce((d->>'dueDays')::integer,0)=0 and not coalesce((d->>'payExcusedStudents')::boolean,false)
      and not exists(select 1 from private.course_platform_records where kind='courses' and id=coalesce(d->>'id',p_command->>'id'));
  end if;
  select data into c from private.course_platform_records where kind='courses' and id=cid;
  fresh:=exists(select 1 from jsonb_array_elements(p_audit) a where a->>'actor'=p_actor::text
    and a->'command'->>'type'='course.create'
    and coalesce(a->'command'->'data'->>'id',a->'command'->>'id')=cid
    and not exists(select 1 from private.course_platform_records r where r.kind='audit' and r.id=a->>'id'));
  today:=(now() at time zone coalesce(c->>'timezone','UTC'))::date::text;
  allowed:=fresh or c->>'createdBy'=p_actor::text or exists(
    select 1 from private.course_platform_records r where r.course_id=cid and
      (r.kind='plans' and (r.data->>'until' is null or r.data->>'until'>today) and r.data->'teachers' ? p_actor::text
       or r.kind='sessions' and r.data->>'status'='planned' and (r.data->>'startsAt')::timestamptz>now() and r.data->'teachers' ? p_actor::text));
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
      return not coalesce((prior->>'paused')::boolean,false) and prior->>'courseId'=cid and prior->'teachers' ? p_actor::text and prior->'teachers'=d->'teachers'
        and prior->>'subjectId'=d->>'subjectId' and prior->>'resourceId' is not distinct from d->>'resourceId';
    end if;
    return d->'teachers'=jsonb_build_array(p_actor::text) and d->>'resourceId' is null
      and not exists(select 1 from private.course_platform_records where kind='plans' and data->>'series'=d->>'series');
  end if;
  return false;
end $$;
revoke all on function private.teacher_cohort_command_allowed(uuid,jsonb,jsonb) from public,anon,authenticated;

do $$ declare definition text; prefix_at integer; suffix_at integer; begin
  select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
  prefix_at:=strpos(definition,'  if not (p_actor is null');
  suffix_at:=strpos(definition,'  if current_revision<>p_expected');
  if prefix_at=0 or suffix_at=0 then raise exception 'Course commit authorization changed; review migration'; end if;
  definition:=substring(definition from 1 for prefix_at-1)||$guard$
  select revision into current_revision from private.course_platform_revision for update;
  if not (p_actor is null and not exists(select 1 from jsonb_array_elements(p_state->'audit') a
    where not exists(select 1 from private.course_platform_records r where r.kind='audit' and r.id=a->>'id') and a->'command'->>'type'<>'renew'))
    and not exists(select 1 from public.profiles where id=p_actor and status='active' and (role='admin' or role='teacher' and
      exists(select 1 from jsonb_array_elements(p_state->'audit') a where not exists(select 1 from private.course_platform_records r where r.kind='audit' and r.id=a->>'id')) and
      not exists(select 1 from jsonb_array_elements(p_state->'audit') a where not exists(select 1 from private.course_platform_records r where r.kind='audit' and r.id=a->>'id')
        and (a->>'actor' is distinct from p_actor::text or not coalesce(private.teacher_cohort_command_allowed(p_actor,a->'command',p_state->'audit'),false)))
    )) then raise exception 'Active administrator access required for this action'; end if;
  if exists(select 1 from private.course_platform_records r join jsonb_array_elements(p_state->'courses') c on c->>'id'=r.id
    where r.kind='courses' and r.data->>'createdBy' is distinct from c->>'createdBy') then raise exception 'Cohort creator cannot be changed'; end if;
  if exists(select 1 from jsonb_array_elements(p_state->'courses') c where not exists(select 1 from private.course_platform_records r where r.kind='courses' and r.id=c->>'id')
    and c->>'createdBy' is distinct from p_actor::text) then raise exception 'New cohort creator must be the authenticated actor'; end if;
$guard$||substring(definition from suffix_at);
  execute definition;
end $$;

-- Drafts and future timetables must have relational membership before the first
-- lesson exists, so the ordinary teaching tools can read their cohort roster.
create function private.sync_course_teacher_membership(p_state jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare previous_flag text;
begin
  previous_flag:=current_setting('aura.course_projection',true);
  perform set_config('aura.course_projection','on',true);
  insert into public.class_teachers(class_id,teacher_id)
  select private.course_platform_uuid(c->>'id'),p.id from jsonb_array_elements(p_state->'courses') c
    join public.profiles p on p.id::text=c->>'createdBy' and p.role='teacher'
  union
  select private.course_platform_uuid(plan->>'courseId'),p.id from jsonb_array_elements(p_state->'plans') plan
    cross join lateral jsonb_array_elements_text(plan->'teachers') t
    join public.profiles p on p.id::text=t and p.role='teacher'
  on conflict(class_id,teacher_id) do nothing;
  perform set_config('aura.course_projection',coalesce(previous_flag,''),true);
end $$;
revoke all on function private.sync_course_teacher_membership(jsonb) from public,anon,authenticated;
do $$ declare definition text; begin
  select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
  definition:=replace(definition,'  return next_revision;',E'  perform private.sync_course_teacher_membership(p_state);\n  return next_revision;');
  execute definition;
end $$;

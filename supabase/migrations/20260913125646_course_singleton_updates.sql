-- Explicit singleton predicates also satisfy hosted safe-update enforcement.
create or replace function public.course_platform_commit(p_actor uuid,p_expected bigint,p_state jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare current_revision bigint; k text; row_data jsonb; next_revision bigint;
begin
  if not (p_actor is null and not exists(select 1 from jsonb_array_elements(p_state->'audit') a where not exists(select 1 from private.course_platform_records r where r.kind='audit' and r.id=a->>'id') and a->'command'->>'type'<>'renew')) and not exists(select 1 from public.profiles where id=p_actor and status='active' and (role='admin' or role='teacher' and not exists(
    select 1 from jsonb_array_elements(p_state->'audit') a where not exists(select 1 from private.course_platform_records r where r.kind='audit' and r.id=a->>'id')
      and (a->'command'->>'type'<>'session.attendance' or not exists(select 1 from private.course_platform_records l where l.kind='sessions' and l.id=a->'command'->'data'->>'id' and l.data->'teachers' ? p_actor::text))
  ))) then raise exception 'Active administrator access required'; end if;
  select revision into current_revision from private.course_platform_revision for update;
  if current_revision<>p_expected then raise exception 'The course or financial data changed. Refresh the preview; your draft is retained'; end if;
  next_revision:=(p_state->>'revision')::bigint;
  if next_revision<>current_revision+1 then raise exception 'Invalid command revision'; end if;
  foreach k in array array['courses','plans','sessions','enrollments','terms','obligations','events','rates','earnings','resources','audit','outbox'] loop
    if jsonb_typeof(p_state->k) is distinct from 'array' then raise exception 'Missing course collection: %',k; end if;
    if exists(select 1 from jsonb_array_elements(p_state->k) d group by d->>'id' having count(*)>1) then raise exception 'Duplicate record identity'; end if;
    -- Retain financial/audit history. Corrections arrive as new records.
    if k in ('audit','events','obligations','earnings','sessions','terms') and exists(
      select 1 from private.course_platform_records r where r.kind=k and not exists(select 1 from jsonb_array_elements(p_state->k) d where d->>'id'=r.id)
    ) then raise exception 'Historical records cannot be deleted'; end if;
    if k in ('audit','events') and exists(
      select 1 from private.course_platform_records r join jsonb_array_elements(p_state->k) d on d->>'id'=r.id
      where r.kind=k and r.data is distinct from d and (k='audit' or r.data->>'status'='settled')
    ) then raise exception 'Settled financial and audit events are immutable'; end if;
    if k not in ('audit','events','obligations','earnings','sessions','terms') then
      delete from private.course_platform_records r where r.kind=k and not exists(select 1 from jsonb_array_elements(p_state->k) d where d->>'id'=r.id);
    end if;
    for row_data in select value from jsonb_array_elements(p_state->k) loop
      insert into private.course_platform_records(kind,id,course_id,student_id,teacher_id,data)
      values(k,row_data->>'id',coalesce(row_data->>'courseId',case when k='courses' then row_data->>'id' end),nullif(row_data->>'studentId','')::uuid,nullif(row_data->>'teacherId','')::uuid,row_data)
      on conflict(kind,id) do update set course_id=excluded.course_id,student_id=excluded.student_id,teacher_id=excluded.teacher_id,data=excluded.data
      where course_platform_records.data is distinct from excluded.data;
    end loop;
  end loop;
  update private.course_platform_revision set revision=next_revision,closed_through=nullif(p_state->>'closedThrough','')::date where singleton;
  return next_revision;
end $$;

create or replace function public.configure_course_maintenance(p_url text) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_url !~ '^https://[a-z0-9]+[.]supabase[.]co$' then raise exception 'Invalid project URL'; end if;
 update private.course_maintenance set url=p_url where singleton;
end $$;

create or replace function public.course_maintenance_complete(p_token text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.course_maintenance where token=p_token) then raise exception 'Invalid maintenance credential'; end if;
 update private.course_maintenance set last_success=now() where singleton;
end $$;

-- Platform integration
create or replace function private.request_course_maintenance() returns void language plpgsql security definer set search_path='' as $$
declare settings private.course_maintenance;
begin
 select * into settings from private.course_maintenance;
 if settings.url is null then return; end if;
 perform net.http_post(url:=settings.url||'/functions/v1/course-maintenance',headers:=jsonb_build_object('Content-Type','application/json','x-course-job-token',settings.token),body:='{}'::jsonb,timeout_milliseconds:=10000);
 update private.course_maintenance set last_attempt=now() where singleton;
end $$;

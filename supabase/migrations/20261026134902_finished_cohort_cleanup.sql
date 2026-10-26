-- Shared, authoritative evidence check: automatically seeded homework is not a marking.
create function private.finished_lesson_has_learning_history(p_lesson uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select 1 from public.attendance where lesson_id=p_lesson)
    or exists(select 1 from public.lesson_homework where lesson_id=p_lesson and
      (updated_by is not null or nullif(btrim(note),'') is not null or status::text not in ('completed','not_assigned')))
    or exists(select 1 from private.lesson_cancellation_audit where lesson_id=p_lesson)
    or exists(select 1 from public.lessons where makeup_for_lesson_id=p_lesson)
$$;

create function private.finished_session_is_protected(p_course text,p_session text) returns boolean
language sql stable set search_path='' as $$
  select private.finished_lesson_has_learning_history(private.course_platform_uuid(p_session))
    or exists(select 1 from private.course_platform_records r where r.kind='sessions' and r.id=p_session and
      (r.data->>'status'='delivered' or coalesce(r.data->'attendance','{}'::jsonb)<>'{}'::jsonb or r.data->>'actualMinutes' is not null))
    or exists(select 1 from private.course_platform_records r where r.kind='earnings' and r.course_id=p_course and r.data->>'sessionId'=p_session and
      (coalesce((r.data->>'committed')::boolean,false) or coalesce((r.data->>'agreed')::boolean,false) or coalesce((r.data->>'approved')::boolean,false)
        or coalesce((r.data->>'paid')::numeric,0)<>0 or coalesce((r.data->>'recovered')::numeric,0)<>0
        or coalesce((r.data->>'adjustment')::numeric,0)+coalesce((r.data->>'attendanceDeduction')::numeric,0)+coalesce((r.data->>'cancellationDeduction')::numeric,0)<>0))
    or exists(select 1 from private.course_platform_records r where r.kind='obligations' and r.course_id=p_course and r.data->'sessionIds' ? p_session and
      (nullif(r.data->>'invoice','') is not null or r.data->>'override' is not null or coalesce((r.data->>'adjustment')::numeric,0)<>0
        or (r.data->>'date')::date<=(select closed_through from private.course_platform_revision where singleton)))
$$;

create function public.course_finish_protected_lessons(p_course_ids text[]) returns text[]
language sql stable security definer set search_path='' as $$
  select coalesce(array_agg(r.id order by r.id),'{}'::text[]) from private.course_platform_records r
  where r.kind='sessions' and r.course_id=any(p_course_ids) and private.finished_session_is_protected(r.course_id,r.id)
$$;
revoke all on function private.finished_lesson_has_learning_history(uuid),private.finished_session_is_protected(text,text),public.course_finish_protected_lessons(text[]) from public,anon,authenticated;
grant execute on function public.course_finish_protected_lessons(text[]) to service_role;

-- Called inside the revision-locked commit, before its immutable-history checks.
-- Only unused records belonging to a freshly reviewed admin finish can be removed.
create function private.prune_finished_course_records(p_actor uuid,p_state jsonb) returns void
language plpgsql set search_path='' as $$
declare finished text[]; removed text[]; relational uuid[]; previous_flag text;
begin
  select coalesce(array_agg(c->>'id'),'{}'::text[]) into finished
  from jsonb_array_elements(p_state->'courses') c where c->>'status'='finished' and exists(
    select 1 from jsonb_array_elements(p_state->'audit') a where a->>'actor'=p_actor::text
      and a->'command'->>'type'='course.status' and a->'command'->>'courseId'=c->>'id'
      and a->'command'->'data'->>'status'='finished'
      and not exists(select 1 from private.course_platform_records old where old.kind='audit' and old.id=a->>'id'));
  if cardinality(finished)=0 then return; end if;
  if not exists(select 1 from public.profiles where id=p_actor and role='admin' and status='active') then
    raise exception 'Active administrator access required';
  end if;
  select coalesce(array_agg(r.id),'{}'::text[]) into removed from private.course_platform_records r
    where r.kind='sessions' and r.course_id=any(finished)
    and not exists(select 1 from jsonb_array_elements(p_state->'sessions') s where s->>'id'=r.id);
  select coalesce(array_agg(private.course_platform_uuid(id)),'{}'::uuid[]) into relational from unnest(removed) id;
  -- Serialize with concurrent attendance/homework writes before checking evidence.
  perform 1 from public.lessons where id=any(relational) order by id for update;
  perform 1 from public.attendance where lesson_id=any(relational) order by lesson_id,student_id for update;
  perform 1 from public.lesson_homework where lesson_id=any(relational) order by lesson_id,student_id for update;
  if exists(select 1 from private.course_platform_records r where r.kind='sessions' and r.id=any(removed)
    and private.finished_session_is_protected(r.course_id,r.id)) then
    raise exception 'Lesson history changed. Review the finished cohort cleanup again';
  end if;
  delete from private.course_platform_records r where r.kind='earnings' and r.course_id=any(finished)
    and r.data->>'sessionId'=any(removed)
    and not exists(select 1 from jsonb_array_elements(p_state->'earnings') e where e->>'id'=r.id);
  delete from private.course_platform_records r where r.kind='obligations' and r.course_id=any(finished)
    and nullif(r.data->>'invoice','') is null and r.data->>'override' is null
    and coalesce((r.data->>'adjustment')::numeric,0)=0
    and not ((r.data->>'date')::date<=coalesce((select closed_through from private.course_platform_revision where singleton),'-infinity'::date))
    and not exists(select 1 from jsonb_array_elements(p_state->'obligations') o where o->>'id'=r.id)
    and (
      (jsonb_array_length(r.data->'sessionIds')>0 and not exists(select 1 from jsonb_array_elements_text(r.data->'sessionIds') as links(session_id) where not(links.session_id=any(removed))) and coalesce(r.data->>'basis','lesson')<>'month')
      or (r.data->>'basis'='month' and not coalesce((r.data->>'committed')::boolean,false)
        and r.data->>'date'>to_char(now() at time zone (select c->>'timezone' from jsonb_array_elements(p_state->'courses') c where c->>'id'=r.course_id),'YYYY-MM-DD'))
    );
  previous_flag:=current_setting('aura.course_projection',true);
  perform set_config('aura.course_projection','on',true);
  -- Children with no saved evidence (homework placeholders, attendance register
  -- placeholders, lesson-teacher links and calendar versions) cascade with the slot.
  delete from public.lessons where id=any(relational);
  perform set_config('aura.course_projection',coalesce(previous_flag,''),true);
  delete from private.course_platform_records where kind='sessions' and id=any(removed);
end $$;
revoke all on function private.prune_finished_course_records(uuid,jsonb) from public,anon,authenticated;

do $$
declare definition text; marker text := '  foreach k in array array[';
begin
  select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
  if strpos(definition,marker)=0 then raise exception 'Course commit changed; review cleanup migration'; end if;
  execute replace(definition,marker,E'  perform private.prune_finished_course_records(p_actor,p_state);\n'||marker);
end $$;

-- Legacy cohorts have no engine snapshot; discard only unrecorded slots there.
create function private.cleanup_finished_legacy_cohort() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.course_platform_id is null and new.status::text='finished' then
    if current_setting('role',true) in ('anon','authenticated') and not exists(
      select 1 from public.profiles where id=(select auth.uid()) and role='admin' and status='active') then
      raise exception 'Active administrator access required';
    end if;
    perform 1 from public.lessons where class_id=new.id order by id for update;
    perform 1 from public.attendance where lesson_id in(select id from public.lessons where class_id=new.id) order by lesson_id,student_id for update;
    perform 1 from public.lesson_homework where lesson_id in(select id from public.lessons where class_id=new.id) order by lesson_id,student_id for update;
    delete from public.lessons l where l.class_id=new.id and l.status<>'completed'
      and not private.finished_lesson_has_learning_history(l.id);
  end if;
  return null;
end $$;
create trigger ab_cleanup_finished_legacy_cohort after update of status on public.classes
  for each row execute function private.cleanup_finished_legacy_cohort();
revoke all on function private.cleanup_finished_legacy_cohort() from public,anon,authenticated;

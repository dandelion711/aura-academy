-- Finishing cancels future lessons and requires outcomes for started lessons.
-- These checks run after projection/legacy cleanup, against the final state.
create or replace function private.check_finished_cohort_lessons() returns trigger
language plpgsql set search_path='' as $$
begin
  -- Old finished cohorts may retain protected, unconfirmed past lessons.
  -- Enforce confirmation when finishing, without breaking unrelated later saves.
  if (tg_op='INSERT' or old.status::text<>'finished') and exists(
    select 1 from public.lessons l join public.classes c on c.id=l.class_id
    where c.id=new.id and c.status::text='finished' and l.status='scheduled' and l.starts_at<now()) then
    raise exception 'Resolve lessons awaiting confirmation before marking this cohort as finished';
  end if;
  if exists(select 1 from public.lessons l join public.classes c on c.id=l.class_id
    where c.id=new.id and c.status::text='finished' and l.status='scheduled' and l.starts_at>=now()) then
    raise exception 'Reopen this finished cohort before adding students or scheduling lessons';
  end if;
  return null;
end $$;

create or replace function private.prune_finished_course_records(p_actor uuid,p_state jsonb) returns void
language plpgsql set search_path='' as $$
declare courses text[]; batch uuid; previous_batch text; after_context jsonb;
begin
  select coalesce(array_agg(c->>'id'),'{}'::text[]) into courses from jsonb_array_elements(p_state->'courses') c
  where c->>'status'='finished' and exists(select 1 from jsonb_array_elements(p_state->'audit') a
    where a->>'actor'=p_actor::text and a->'command'->>'type'='course.status'
      and a->'command'->>'courseId'=c->>'id' and a->'command'->'data'->>'status'='finished'
      and not exists(select 1 from private.course_platform_records r where r.kind='audit' and r.id=a->>'id'));
  if cardinality(courses)=0 then return; end if;
  if not exists(select 1 from public.profiles where id=p_actor and role='admin' and status='active') then raise exception 'Active administrator access required'; end if;
  -- Check the reviewed result and prevent stale backends from silently pruning
  -- a started, unconfirmed lesson. A fresh outcome in this batch may resolve it.
  if exists(select 1 from jsonb_array_elements(p_state->'sessions') s
    where s->>'courseId'=any(courses) and s->>'status'='planned'
      and (s->>'startsAt')::timestamptz<now())
    or exists(select 1 from private.course_platform_records r
      where r.kind='sessions' and r.course_id=any(courses)
        and r.data->>'status'='planned' and (r.data->>'startsAt')::timestamptz<now()
        and not exists(select 1 from jsonb_array_elements(p_state->'sessions') s
          where s->>'id'=r.id and s->>'status' in ('delivered','cancelled'))
        and not exists(select 1 from jsonb_array_elements(p_state->'audit') a
          where a->>'actor'=p_actor::text and a->'command'->>'type'='session.outcome'
            and a->'command'->>'courseId'=r.course_id and a->'command'->'data'->>'id'=r.id
            and a->'command'->'data'->>'status' in ('delivered','cancelled')
            and not exists(select 1 from private.course_platform_records old where old.kind='audit' and old.id=a->>'id'))) then
    raise exception 'Resolve lessons awaiting confirmation before marking this cohort as finished';
  end if;
  if exists(select 1 from jsonb_array_elements(p_state->'sessions') s
    where s->>'courseId'=any(courses) and s->>'status'='planned') then
    raise exception 'Reopen this finished cohort before adding students or scheduling lessons';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'id',item->>'id','data',item) order by kind,item->>'id'),'[]'::jsonb)
    into after_context from unnest(array['courses','plans','sessions','enrollments','terms','obligations','rates','earnings']) as kinds(kind)
    cross join lateral jsonb_array_elements(p_state->kind) item
    where coalesce(item->>'courseId',case when kind='courses' then item->>'id' end)=any(courses);
  insert into private.deprecated_cohort_batches(course_ids,actor_id,closed_through,before_engine,after_engine)
    select courses,p_actor,closed_through,private.deprecated_engine_context(courses),after_context
      from private.course_platform_revision where singleton returning id into batch;
  previous_batch:=current_setting('aura.deprecation_batch',true);
  perform set_config('aura.deprecation_batch',batch::text,true);
  perform private.move_finished_records_from_active_storage(p_actor,p_state);
  perform set_config('aura.deprecation_batch',coalesce(previous_batch,''),true);
end $$;

-- Legacy cohorts resolve started lessons first, then cancel upcoming teaching.
create or replace function private.cleanup_finished_legacy_cohort() returns trigger
language plpgsql security definer set search_path='' as $$
declare batch uuid; previous_batch text;
begin
  if new.course_platform_id is not null or new.status::text<>'finished' then return null; end if;
  if current_setting('role',true) in ('anon','authenticated') and not exists(
    select 1 from public.profiles where id=(select auth.uid()) and role='admin' and status='active') then raise exception 'Active administrator access required'; end if;
  perform 1 from public.lessons where class_id=new.id order by id for update;
  perform 1 from public.attendance where lesson_id in(select id from public.lessons where class_id=new.id) order by lesson_id,student_id for update;
  perform 1 from public.lesson_homework where lesson_id in(select id from public.lessons where class_id=new.id) order by lesson_id,student_id for update;
  if exists(select 1 from public.lessons where class_id=new.id and status='scheduled' and starts_at<now()) then
    raise exception 'Resolve lessons awaiting confirmation before marking this cohort as finished';
  end if;
  if not exists(select 1 from public.lessons l where l.class_id=new.id and l.status<>'completed' and not private.finished_lesson_has_learning_history(l.id)) then
    update public.lessons set status='cancelled'
      where class_id=new.id and status='scheduled' and starts_at>=now();
    return null;
  end if;
  insert into private.deprecated_cohort_batches(legacy_class_id,actor_id,before_legacy,after_legacy)
    values(new.id,auth.uid(),to_jsonb(old),to_jsonb(new)) returning id into batch;
  update public.lessons set status='cancelled'
    where class_id=new.id and status='scheduled' and starts_at>=now();
  previous_batch:=current_setting('aura.deprecation_batch',true);
  perform set_config('aura.deprecation_batch',batch::text,true);
  delete from public.lessons l where l.class_id=new.id and l.status<>'completed' and not private.finished_lesson_has_learning_history(l.id);
  perform set_config('aura.deprecation_batch',coalesce(previous_batch,''),true);
  return null;
end $$;

revoke all on function private.check_finished_cohort_lessons(),
  private.prune_finished_course_records(uuid,jsonb), private.cleanup_finished_legacy_cohort()
  from public,anon,authenticated;

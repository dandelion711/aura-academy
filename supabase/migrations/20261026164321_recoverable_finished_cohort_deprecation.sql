-- Deprecated data is cold storage: neither portal snapshots nor public tables load it.
create table private.deprecated_cohort_batches (
  id uuid primary key default gen_random_uuid(),
  state text not null default 'deprecated' check(state in ('deprecated','restored')),
  course_ids text[] not null default '{}',
  legacy_class_id uuid,
  actor_id uuid,
  created_at timestamptz not null default now(),
  closed_through date,
  before_engine jsonb not null default '[]',
  after_engine jsonb not null default '[]',
  before_legacy jsonb,
  after_legacy jsonb,
  restored_at timestamptz,
  restored_by uuid,
  reason text
);
create table private.deprecated_cohort_rows (
  sequence bigint generated always as identity primary key,
  batch_id uuid not null references private.deprecated_cohort_batches(id) on delete restrict,
  schema_name text not null,
  table_name text not null,
  row_data jsonb not null
);
create index deprecated_cohort_rows_batch_idx on private.deprecated_cohort_rows(batch_id,sequence);
alter table private.deprecated_cohort_batches enable row level security;
alter table private.deprecated_cohort_rows enable row level security;
revoke all on private.deprecated_cohort_batches,private.deprecated_cohort_rows from public,anon,authenticated;

create function private.deprecated_engine_context(p_courses text[]) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'id',id,'data',data) order by kind,id),'[]'::jsonb)
  from private.course_platform_records where course_id=any(p_courses)
    and kind in ('courses','plans','sessions','enrollments','terms','obligations','rates','earnings')
$$;

-- Capture parent and cascading child rows before they leave active storage.
create function private.preserve_deprecated_row() returns trigger
language plpgsql security definer set search_path='' as $$
declare batch uuid := nullif(current_setting('aura.deprecation_batch',true),'')::uuid;
begin
  if batch is not null and exists(select 1 from private.deprecated_cohort_batches where id=batch and state='deprecated') then
    insert into private.deprecated_cohort_rows(batch_id,schema_name,table_name,row_data)
      values(batch,tg_table_schema,tg_table_name,to_jsonb(old));
  end if;
  return old;
end $$;
-- Follow the actual FK graph, including optional calendar and future child tables.
do $$
declare child record;
begin
  for child in
    with recursive owned(oid) as (
      select 'public.lessons'::regclass::oid
      union
      select c.conrelid from pg_constraint c join owned p on c.confrelid=p.oid where c.contype='f'
    )
    select n.nspname,c.relname from owned p join pg_class c on c.oid=p.oid
      join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private')
  loop
    execute format('create trigger zz_preserve_deprecated_row before delete on %I.%I for each row execute function private.preserve_deprecated_row()',child.nspname,child.relname);
  end loop;
end $$;

-- Keep the old active-storage removal validation, but it can now run only
-- inside wrappers that preserve full source context and every departing SQL row.
do $$
declare definition text;
begin
  select pg_get_functiondef('private.prune_finished_course_records(uuid,jsonb)'::regprocedure) into definition;
  if strpos(definition,'FUNCTION private.prune_finished_course_records(')=0 then raise exception 'Cleanup definition changed'; end if;
  execute replace(definition,'FUNCTION private.prune_finished_course_records(','FUNCTION private.move_finished_records_from_active_storage(');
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
  -- Also blocks old clients/backends that attempted to remove upcoming lessons.
  if exists(select 1 from private.course_platform_records r where r.kind='sessions' and r.course_id=any(courses)
    and r.data->>'status'<>'cancelled' and (r.data->>'startsAt')::timestamptz+make_interval(mins=>(r.data->>'minutes')::integer)>now()) then
    raise exception 'Resolve upcoming or ongoing lessons before marking this cohort as finished';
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

-- The legacy path also checks the block first and preserves all cascading rows.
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
  if exists(select 1 from public.lessons where class_id=new.id and status<>'cancelled' and starts_at+make_interval(mins=>duration_minutes)>now()) then
    raise exception 'Resolve upcoming or ongoing lessons before marking this cohort as finished';
  end if;
  if not exists(select 1 from public.lessons l where l.class_id=new.id and l.status<>'completed' and not private.finished_lesson_has_learning_history(l.id)) then
    return null;
  end if;
  insert into private.deprecated_cohort_batches(legacy_class_id,actor_id,before_legacy,after_legacy)
    values(new.id,auth.uid(),to_jsonb(old),to_jsonb(new)) returning id into batch;
  previous_batch:=current_setting('aura.deprecation_batch',true);
  perform set_config('aura.deprecation_batch',batch::text,true);
  delete from public.lessons l where l.class_id=new.id and l.status<>'completed' and not private.finished_lesson_has_learning_history(l.id);
  perform set_config('aura.deprecation_batch',coalesce(previous_batch,''),true);
  return null;
end $$;

-- Backend-only export is available even when automatic restoration would conflict.
create function public.export_deprecated_cohort_data(p_actor uuid,p_batch uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role='admin' and status='active') then raise exception 'Active administrator access required'; end if;
  select to_jsonb(b)||jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r) order by sequence) from private.deprecated_cohort_rows r where batch_id=b.id),'[]'::jsonb)) into result
    from private.deprecated_cohort_batches b where b.id=p_batch;
  if result is null then raise exception 'Deprecated data batch not found'; end if;
  return result;
end $$;

-- Restore a whole captured cohort context atomically; never overwrite newer edits.
create function public.restore_deprecated_cohort_data(p_actor uuid,p_batch uuid,p_expected bigint,p_reason text) returns bigint
language plpgsql security definer set search_path='' as $$
declare b private.deprecated_cohort_batches; rev bigint; closed date; item jsonb; row_item record; previous_flag text; previous_batch text; target regclass; primary_columns text; primary_match text; insert_columns text; selected_columns text; update_columns text; conflict_clause text; collision boolean;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role='admin' and status='active') then raise exception 'Active administrator access required'; end if;
  if nullif(btrim(p_reason),'') is null then raise exception 'Enter a reason for the recovery'; end if;
  select revision,closed_through into rev,closed from private.course_platform_revision where singleton for update;
  if p_expected is null or rev<>p_expected then raise exception 'Refresh before recovering deprecated records'; end if;
  select * into b from private.deprecated_cohort_batches where id=p_batch for update;
  if not found then raise exception 'Deprecated data batch not found'; end if;
  if b.state='restored' then raise exception 'This deprecated data batch has already been restored'; end if;
  -- Recovery is rare and backend-only: readers remain unblocked, while these
  -- locks prevent a new SQL row from appearing between collision checks and
  -- restoring trigger-generated placeholders.
  perform 1 from public.classes where course_platform_id=any(b.course_ids) or id=b.legacy_class_id order by id for update;
  for row_item in select distinct schema_name,table_name from private.deprecated_cohort_rows where batch_id=b.id order by schema_name,table_name loop
    execute format('lock table %I.%I in share row exclusive mode',row_item.schema_name,row_item.table_name);
  end loop;
  if cardinality(b.course_ids)>0 and (private.deprecated_engine_context(b.course_ids) is distinct from b.after_engine or closed is distinct from b.closed_through) then
    raise exception 'The cohort changed after deprecation. Export the preserved data for manual recovery';
  end if;
  if b.legacy_class_id is not null and (select to_jsonb(c) from public.classes c where id=b.legacy_class_id) is distinct from b.after_legacy then
    raise exception 'The cohort changed after deprecation. Export the preserved data for manual recovery';
  end if;
  -- Reject real collisions before insert triggers can create harmless placeholders.
  for row_item in select * from private.deprecated_cohort_rows where batch_id=b.id order by sequence loop
    target:=format('%I.%I',row_item.schema_name,row_item.table_name)::regclass;
    select string_agg(format('t.%I is not distinct from r.%I',a.attname,a.attname),' and ' order by a.attnum)
      into primary_match from pg_attribute a join pg_index i on i.indrelid=a.attrelid and i.indisprimary
      where a.attrelid=target and a.attnum=any(i.indkey);
    if primary_match is not null then
      execute format('select exists(select 1 from %s t cross join jsonb_populate_record(null::%s,$1) r where %s)',target,target,primary_match)
        into collision using row_item.row_data;
      if collision then raise exception 'An active record conflicts with the deprecated data. Export it for manual recovery'; end if;
    end if;
  end loop;
  previous_flag:=current_setting('aura.course_projection',true);
  previous_batch:=current_setting('aura.deprecation_batch',true);
  perform set_config('aura.course_projection','on',true);
  perform set_config('aura.deprecation_batch','',true);
  if cardinality(b.course_ids)>0 then
    delete from private.course_platform_records where course_id=any(b.course_ids) and kind in ('courses','plans','sessions','enrollments','terms','obligations','rates','earnings');
    for item in select value from jsonb_array_elements(b.before_engine) loop
      insert into private.course_platform_records(kind,id,course_id,student_id,teacher_id,data)
        values(item->>'kind',item->>'id',coalesce(item->'data'->>'courseId',case when item->>'kind'='courses' then item->>'id' end),
          nullif(item->'data'->>'studentId','')::uuid,nullif(item->'data'->>'teacherId','')::uuid,item->'data');
      if item->>'kind'='courses' then
        update public.classes set status=(item->'data'->>'status')::public.cohort_status,is_active=(item->'data'->>'status'='active')
          where course_platform_id=item->>'id';
      end if;
    end loop;
  else
    update public.classes set status=(b.before_legacy->>'status')::public.cohort_status,is_active=(b.before_legacy->>'is_active')::boolean where id=b.legacy_class_id;
  end if;
  for row_item in select * from private.deprecated_cohort_rows where batch_id=b.id order by sequence loop
    -- Schema/table names were captured by trusted row triggers, never client input.
    target:=format('%I.%I',row_item.schema_name,row_item.table_name)::regclass;
    select string_agg(format('%I',a.attname),',' order by a.attnum),string_agg(format('r.%I',a.attname),',' order by a.attnum)
      into insert_columns,selected_columns from pg_attribute a
      where a.attrelid=target and a.attnum>0 and not a.attisdropped and a.attgenerated='';
    select string_agg(format('%I',a.attname),',' order by a.attnum) into primary_columns
      from pg_attribute a join pg_index i on i.indrelid=a.attrelid and i.indisprimary
      where a.attrelid=target and a.attnum=any(i.indkey);
    select string_agg(format('%I=excluded.%I',a.attname,a.attname),',' order by a.attnum) into update_columns
      from pg_attribute a where a.attrelid=target and a.attnum>0 and not a.attisdropped and a.attgenerated=''
        and not exists(select 1 from pg_index i where i.indrelid=target and i.indisprimary and a.attnum=any(i.indkey));
    conflict_clause:=case when primary_columns is null then '' when update_columns is null then 'on conflict ('||primary_columns||') do nothing'
      else 'on conflict ('||primary_columns||') do update set '||update_columns end;
    -- Any collision here was seeded by restoring the parent (e.g. calendar
    -- versions or empty homework); restore the captured values exactly.
    execute format('insert into %s (%s) overriding system value select %s from jsonb_populate_record(null::%s,$1) r %s',
      target,insert_columns,selected_columns,target,conflict_clause) using row_item.row_data;
  end loop;
  perform set_config('aura.course_projection',coalesce(previous_flag,''),true);
  perform set_config('aura.deprecation_batch',coalesce(previous_batch,''),true);
  update private.course_platform_revision set revision=rev+1 where singleton;
  insert into private.course_platform_records(kind,id,data)
    values('audit','restore-deprecated/'||b.id::text,jsonb_build_object('id','restore-deprecated/'||b.id::text,'actor',p_actor,'at',now(),
      'command',jsonb_build_object('id','restore-deprecated/'||b.id::text,'type','course.restore_deprecated','reason',btrim(p_reason),'data',jsonb_build_object('batchId',b.id))));
  update private.deprecated_cohort_batches set state='restored',restored_at=now(),restored_by=p_actor,reason=btrim(p_reason) where id=b.id;
  return rev+1;
end $$;
revoke all on function private.deprecated_engine_context(text[]),private.preserve_deprecated_row(),private.move_finished_records_from_active_storage(uuid,jsonb),
  public.export_deprecated_cohort_data(uuid,uuid),public.restore_deprecated_cohort_data(uuid,uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.export_deprecated_cohort_data(uuid,uuid),public.restore_deprecated_cohort_data(uuid,uuid,bigint,text) to service_role;

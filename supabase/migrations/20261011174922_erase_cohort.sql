-- Erasure is deliberately separate from commits, which still enforce immutable history.
-- Only the authenticated Edge service may call it, on behalf of an active administrator.
create function private.cohort_command_after_erasure(p_command jsonb,p_course text,p_owned text[])
returns jsonb language plpgsql immutable set search_path='' as $$
declare command jsonb:=p_command; legs jsonb;
begin
  if command->>'type'='receipt.record' and jsonb_typeof(command->'data'->'legs')='array' then
    select coalesce(jsonb_agg(leg order by ordinal),'[]'::jsonb) into legs
    from jsonb_array_elements(command->'data'->'legs') with ordinality x(leg,ordinal)
    where leg->>'courseId' is distinct from p_course;
    if jsonb_array_length(legs)=0 then return null; end if;
    command:=jsonb_set(command,'{data,legs}',legs);
    command:=jsonb_set(command,'{data,amount}',(select to_jsonb(sum((leg->>'amount')::bigint)) from jsonb_array_elements(legs) leg));
    if command->>'courseId'=p_course then command:=command-'courseId'; end if;
  end if;
  if exists(
    select 1 from jsonb_path_query(command,'strict $.**') node
    cross join lateral jsonb_each(case when jsonb_typeof(node)='object' then node else '{}'::jsonb end) field
    where field.key in ('id','courseId','toCourseId','sessionId') and field.value #>> '{}' = any(p_owned)
      or field.key='ids' and exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(field.value)='array' then field.value else '[]'::jsonb end) id where id=any(p_owned))
  ) then return null; end if;
  return command;
end $$;
revoke all on function private.cohort_command_after_erasure(jsonb,text,text[]) from public,anon,authenticated;

create function private.cohort_report_items_after_erasure(p_items jsonb,p_class uuid)
returns jsonb language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg(item order by ordinal),'[]'::jsonb)
  from jsonb_array_elements(coalesce(p_items,'[]'::jsonb)) with ordinality x(item,ordinal)
  where item->>'class_id' is distinct from p_class::text;
$$;
revoke all on function private.cohort_report_items_after_erasure(jsonb,uuid) from public,anon,authenticated;

-- Keep the dated-schedule guard for ordinary edits, with a narrowly scoped
-- exception for the privileged, atomic erasure of its owning cohort.
create or replace function private.remove_future_lessons_for_subject_schedule_slot() returns trigger
language plpgsql set search_path='' as $$
begin
  if current_user not in ('anon','authenticated') and current_setting('aura.course_erasure',true)=old.class_id::text then return old; end if;
  raise exception 'End or pause the weekly lesson with a dated schedule change instead of deleting it';
end $$;

create function public.course_platform_erase(p_actor uuid,p_course text,p_expected bigint,p_confirmation text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_revision bigint; cohort jsonb; cid uuid; owned text[]; lesson_ids uuid[];
  report_ids uuid[]; shared_events text[]; record record; command jsonb; commands jsonb;
  previous_flag text; previous_erasure text; legs jsonb;
begin
  if p_actor is null or not exists(select 1 from public.profiles where id=p_actor and role='admin' and status='active') then
    raise exception 'Active administrator access required';
  end if;
  select r.revision into current_revision from private.course_platform_revision r where singleton for update;
  if p_expected is distinct from current_revision then
    raise exception 'The cohort or financial data changed. Refresh and confirm erasure again';
  end if;
  select data into cohort from private.course_platform_records where kind='courses' and id=p_course;
  if cohort is null then raise exception 'Cohort not found'; end if;
  if p_confirmation is distinct from cohort->>'name' then raise exception 'Type the cohort name to confirm'; end if;
  cid:=private.course_platform_uuid(p_course);
  select coalesce(array_agg(id),'{}'::text[]) || array[p_course] into owned
  from private.course_platform_records where course_id=p_course and kind<>'audit'
    or kind='events' and jsonb_array_length(data->'legs')>0
      and not exists(select 1 from jsonb_array_elements(data->'legs') leg where leg->>'courseId' is distinct from p_course);
  select coalesce(array_agg(id),'{}'::uuid[]) into lesson_ids from public.lessons where class_id=cid;

  -- Remove only this cohort's allocations. Other allocations retain identity,
  -- status, payer, currency, and source references; their amount is the surviving total.
  for record in select * from private.course_platform_records where kind='events' and exists(
    select 1 from jsonb_array_elements(data->'legs') leg where leg->>'courseId'=p_course
  ) loop
    select coalesce(jsonb_agg(leg order by ordinal),'[]'::jsonb) into legs
    from jsonb_array_elements(record.data->'legs') with ordinality x(leg,ordinal)
    where leg->>'courseId' is distinct from p_course;
    update private.course_platform_records set data=jsonb_set(jsonb_set(data,'{legs}',legs),'{amount}',
      case when data->>'kind'='transfer' then data->'amount' else
        to_jsonb((case when (data->>'amount')::bigint<0 then -1 else 1 end)*
          coalesce((select abs(sum((leg->>'amount')::bigint)) from jsonb_array_elements(legs) leg),0)) end)
    where kind='events' and id=record.id;
  end loop;
  -- Retain source metadata needed by a surviving correction, even if its allocation was erased.
  with recursive retained(id) as (
    select id from private.course_platform_records where kind='events' and jsonb_array_length(data->'legs')>0
    union
    select source.id from retained child join private.course_platform_records r on r.kind='events' and r.id=child.id
    join private.course_platform_records source on source.kind='events' and source.id=r.data->>'source'
  ) select coalesce(array_agg(id),'{}'::text[]) into shared_events from retained;
  delete from private.course_platform_records where kind='events' and id=any(owned) and not(id=any(shared_events));

  -- Audit and drafts have nested references, rather than a course_id column.
  for record in select * from private.course_platform_records where kind in ('audit','drafts') loop
    if record.kind='audit' then
      command:=private.cohort_command_after_erasure(record.data->'command',p_course,owned);
      if command is null and (record.id=any(shared_events) or record.data->'command'->'data'->>'id'=any(shared_events)) then
        command:=((record.data->'command')-'courseId'-'data') || jsonb_build_object('data',jsonb_build_object('id',
          case when record.id=any(shared_events) then record.id else record.data->'command'->'data'->>'id' end));
      end if;
      if command is null and exists(select 1 from private.course_platform_records c where c.kind='courses' and c.id<>p_course
        and c.id in (record.data->'command'->>'courseId',record.data->'command'->'data'->>'toCourseId')) then
        command:=((record.data->'command')-'courseId'-'data') || jsonb_build_object('courseId',
          case when record.data->'command'->>'courseId' is not null and record.data->'command'->>'courseId'<>p_course then record.data->'command'->>'courseId'
            else record.data->'command'->'data'->>'toCourseId' end,'data','{}'::jsonb);
      end if;
      if command is null then
        delete from private.course_platform_records where kind='audit' and id=record.id;
      elsif command is distinct from record.data->'command' then
        update private.course_platform_records set data=jsonb_set(data,'{command}',command) where kind='audit' and id=record.id;
      end if;
    else
      select coalesce(jsonb_agg(clean order by ordinal),'[]'::jsonb) into commands
      from jsonb_array_elements(record.data->'commands') with ordinality x(item,ordinal)
      cross join lateral (select private.cohort_command_after_erasure(item,p_course,owned) clean) c where clean is not null;
      if commands is not distinct from record.data->'commands' then continue; end if;
      if jsonb_array_length(commands)=0 then
        delete from private.course_platform_records where kind='drafts' and id=record.id;
      else
        update private.course_platform_records set data=jsonb_set(data,'{commands}',commands) where kind='drafts' and id=record.id;
      end if;
    end if;
  end loop;
  delete from private.course_platform_records where course_id=p_course;

  -- Legacy combined reports are shared. Prune the erased cohort from each copy
  -- and reconciliation, keeping report links and all other cohort evaluations.
  select coalesce(array_agg(r.id),'{}'::uuid[]) into report_ids from public.monthly_reports r where r.class_id=cid or
    r.class_id is null and (exists(select 1 from jsonb_array_elements(r.required_subjects) item where item->>'class_id'=cid::text)
      or exists(select 1 from public.monthly_report_versions v cross join lateral jsonb_array_elements(v.snapshot->'subjects') item where v.report_id=r.id and item->>'class_id'=cid::text)
      or exists(select 1 from public.monthly_report_reconciliations history cross join lateral jsonb_array_elements(history.previous_subjects || history.required_subjects) item where history.report_id=r.id and item->>'class_id'=cid::text))
    and not exists(select 1 from jsonb_array_elements(r.required_subjects) item where item->>'class_id' is distinct from cid::text)
    and not exists(select 1 from public.monthly_report_versions v cross join lateral jsonb_array_elements(v.snapshot->'subjects') item where v.report_id=r.id and item->>'class_id' is distinct from cid::text)
    and not exists(select 1 from public.monthly_report_reconciliations history cross join lateral jsonb_array_elements(history.previous_subjects || history.required_subjects) item where history.report_id=r.id and item->>'class_id' is distinct from cid::text);
  delete from public.notifications n where n.target->>'cohort'=cid::text or n.target->>'class_id'=cid::text
    or n.target->>'lesson'=any(lesson_ids::text[])
    or exists(select 1 from public.monthly_report_versions v where v.report_id=any(report_ids) and n.target->>'report'=v.id::text)
    or exists(select 1 from public.announcements a where a.class_id=cid and n.target->>'announcement'=a.id::text);
  delete from public.monthly_reports where id=any(report_ids);
  update public.monthly_reports set required_subjects=private.cohort_report_items_after_erasure(required_subjects,cid)
    where class_id is null and exists(select 1 from jsonb_array_elements(required_subjects) item where item->>'class_id'=cid::text);
  update public.monthly_report_versions set snapshot=jsonb_set(snapshot,'{subjects}',private.cohort_report_items_after_erasure(snapshot->'subjects',cid))
    where exists(select 1 from jsonb_array_elements(snapshot->'subjects') item where item->>'class_id'=cid::text);
  update public.monthly_report_reconciliations set
    previous_subjects=private.cohort_report_items_after_erasure(previous_subjects,cid),
    required_subjects=private.cohort_report_items_after_erasure(required_subjects,cid)
    where exists(select 1 from jsonb_array_elements(previous_subjects || required_subjects) item where item->>'class_id'=cid::text);

  previous_flag:=current_setting('aura.course_projection',true);
  previous_erasure:=current_setting('aura.course_erasure',true);
  perform set_config('aura.course_projection','on',true);
  perform set_config('aura.course_erasure',cid::text,true);
  -- Explicitly clear restrictive references and records that would otherwise
  -- be detached by SET NULL. The remaining owned records cascade from classes.
  delete from public.certificates where class_id=cid;
  delete from public.payments where class_id=cid;
  delete from private.lesson_cancellation_audit where lesson_id=any(lesson_ids);
  update public.lessons set makeup_for_lesson_id=null where makeup_for_lesson_id=any(lesson_ids);
  delete from public.lessons where class_id=cid;
  delete from private.schedule_change_audit where request_id in (
    select change.id from public.schedule_changes change join public.subject_schedule_slots slot on slot.id=change.slot_id where slot.class_id=cid);
  delete from public.schedule_changes where slot_id in(select id from public.subject_schedule_slots where class_id=cid);
  delete from public.subject_schedule_slots where class_id=cid;
  delete from public.classes where id=cid and course_platform_id=p_course;
  perform set_config('aura.course_projection',coalesce(previous_flag,''),true);
  perform set_config('aura.course_erasure',coalesce(previous_erasure,''),true);
  update private.course_platform_revision set revision=current_revision+1 where singleton;
  return public.course_platform_snapshot();
end $$;
revoke all on function public.course_platform_erase(uuid,text,bigint,text) from public,anon,authenticated;
grant execute on function public.course_platform_erase(uuid,text,bigint,text) to service_role;

-- Draft saves share the erasure lock so an in-flight save cannot resurrect
-- removed commands. Later saves must reference surviving or newly drafted cohorts.
create or replace function public.course_platform_draft(p_actor uuid,p_id text,p_revision bigint,p_commands jsonb,p_delete boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare affected integer; current_revision bigint;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role='admin' and status='active') then raise exception 'Active administrator access required'; end if;
  select revision into current_revision from private.course_platform_revision where singleton for update;
  if exists(select 1 from private.course_platform_records where kind='drafts' and id=p_id and data->>'actor'<>p_actor::text) then raise exception 'This draft belongs to another administrator'; end if;
  if p_delete then delete from private.course_platform_records where kind='drafts' and id=p_id; return; end if;
  if jsonb_typeof(p_commands) is distinct from 'array' then raise exception 'Invalid draft'; end if;
  if p_revision is distinct from current_revision then raise exception 'The cohort or financial data changed. Refresh before saving this draft'; end if;
  if exists(
    select 1 from jsonb_path_query(p_commands,'strict $.**') node
    cross join lateral jsonb_each(case when jsonb_typeof(node)='object' then node else '{}'::jsonb end) field
    where field.key in ('courseId','toCourseId') and coalesce(field.value #>> '{}','')<>''
      and not exists(select 1 from private.course_platform_records r where r.kind='courses' and r.id=field.value #>> '{}')
      and not exists(select 1 from jsonb_array_elements(p_commands) c where c->>'type'='course.create' and coalesce(c->'data'->>'id',c->>'id')=field.value #>> '{}')
  ) then raise exception 'A cohort in this draft no longer exists. Refresh before saving'; end if;
  insert into private.course_platform_records(kind,id,data) values('drafts',p_id,jsonb_build_object('id',p_id,'actor',p_actor,'revision',p_revision,'commands',p_commands))
  on conflict(kind,id) do update set data=excluded.data where course_platform_records.data->>'actor'=excluded.data->>'actor';
  get diagnostics affected=row_count;
  if affected=0 then raise exception 'This draft belongs to another administrator'; end if;
end $$;

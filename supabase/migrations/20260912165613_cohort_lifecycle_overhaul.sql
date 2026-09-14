-- The authenticated edge service evaluates commands; PostgreSQL owns atomic persistence,
-- optimistic revisions, audit retention, and the durable notification queue.
create table private.course_platform_revision (
  singleton boolean primary key default true check(singleton),
  revision bigint not null default 0,
  closed_through date
);
insert into private.course_platform_revision(singleton) values(true);
create table private.course_platform_records (
  kind text not null check(kind in ('courses','plans','sessions','enrollments','terms','obligations','events','rates','earnings','resources','drafts','audit','outbox')),
  id text not null,
  course_id text,
  student_id uuid,
  teacher_id uuid,
  data jsonb not null check(jsonb_typeof(data)='object'),
  primary key(kind,id),
  check(data->>'id'=id)
);
create index course_platform_course_idx on private.course_platform_records(course_id,kind);
create index course_platform_student_idx on private.course_platform_records(student_id,kind) where student_id is not null;
create index course_platform_teacher_idx on private.course_platform_records(teacher_id,kind) where teacher_id is not null;
alter table private.course_platform_revision enable row level security;
alter table private.course_platform_records enable row level security;
revoke all on private.course_platform_revision,private.course_platform_records from public,anon,authenticated;

create function public.course_platform_snapshot() returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; k text;
begin
  perform 1 from private.course_platform_revision for share;
  select jsonb_build_object('revision',revision,'closedThrough',closed_through) into result from private.course_platform_revision;
  foreach k in array array['courses','plans','sessions','enrollments','terms','obligations','events','rates','earnings','resources','drafts','audit','outbox'] loop
    result:=result||jsonb_build_object(k,coalesce((select jsonb_agg(data order by id) from private.course_platform_records where kind=k),'[]'::jsonb));
  end loop;
  return result;
end $$;
revoke all on function public.course_platform_snapshot() from public,anon,authenticated;
grant execute on function public.course_platform_snapshot() to service_role;

create function public.course_platform_commit(p_actor uuid,p_expected bigint,p_state jsonb) returns bigint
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
  update private.course_platform_revision set revision=next_revision,closed_through=nullif(p_state->>'closedThrough','')::date;
  return next_revision;
end $$;
revoke all on function public.course_platform_commit(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.course_platform_commit(uuid,bigint,jsonb) to service_role;

-- Draft writes do not alter the published revision or trigger financial refresh.
create function public.course_platform_draft(p_actor uuid,p_id text,p_revision bigint,p_commands jsonb,p_delete boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare affected integer;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role='admin' and status='active') then raise exception 'Active administrator access required'; end if;
  if exists(select 1 from private.course_platform_records where kind='drafts' and id=p_id and data->>'actor'<>p_actor::text) then raise exception 'This draft belongs to another administrator'; end if;
  if p_delete then delete from private.course_platform_records where kind='drafts' and id=p_id; return; end if;
  if jsonb_typeof(p_commands)<>'array' then raise exception 'Invalid draft'; end if;
  insert into private.course_platform_records(kind,id,data) values('drafts',p_id,jsonb_build_object('id',p_id,'actor',p_actor,'revision',p_revision,'commands',p_commands))
  on conflict(kind,id) do update set data=excluded.data where course_platform_records.data->>'actor'=excluded.data->>'actor';
  get diagnostics affected=row_count;
  if affected=0 then raise exception 'This draft belongs to another administrator'; end if;
end $$;
revoke all on function public.course_platform_draft(uuid,text,bigint,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.course_platform_draft(uuid,text,bigint,jsonb,boolean) to service_role;

-- Existing homework/performance screens keep their relational calendar references.
-- The new command service is the sole writer of managed calendar projections.
alter table public.classes add column course_platform_id text unique;
alter table private.course_platform_records add constraint course_record_student_fk foreign key(student_id) references public.profiles(id) on delete restrict;
alter table private.course_platform_records add constraint course_record_teacher_fk foreign key(teacher_id) references public.profiles(id) on delete restrict;
create function private.course_platform_uuid(p_id text) returns uuid language sql immutable strict set search_path='' as $$select md5('aura/course-platform/'||p_id)::uuid$$;
revoke all on function private.course_platform_uuid(text) from public,anon,authenticated;

-- Preserve existing trigger bodies for legacy cohorts. Only the trusted projection
-- function sets this transaction-local flag; client roles cannot invoke it.
do $$
declare signature text; definition text;
begin
  foreach signature in array array[
    'private.check_cohort_dates_permission()','private.cohort_dates_changed()',
    'private.enforce_cohort_activation_readiness()','private.billing_source_changed()',
    'private.billing_lesson_batch_changed()','private.remember_student_billing_pause()',
    'private.end_assignments_after_teacher_membership()','private.ensure_cohort_teacher_payment_rate()',
    'private.guard_makeup_metadata()','private.reconcile_assignment_schedule()','private.populate_lesson_dependents()',
    'private.populate_homework_for_enrollment()','private.reconcile_replaced_lesson_teacher()'
  ] loop
    select pg_get_functiondef(signature::regprocedure) into definition;
    definition:=regexp_replace(definition,'\mBEGIN\M',E'BEGIN\n IF current_setting(''aura.course_projection'',true)=''on'' THEN IF TG_OP=''DELETE'' THEN RETURN OLD; ELSE RETURN NEW; END IF; END IF;','i');
    execute definition;
  end loop;
  -- Scheduled legacy billing refresh must never create a second financial ledger
  -- for managed courses. Their balances come only from course obligations/events.
  select pg_get_functiondef('private.refresh_student_billing(uuid)'::regprocedure) into definition;
  definition:=regexp_replace(definition,'join public.classes cl on cl.id\s*=\s*e.class_id','join public.classes cl on cl.id=e.class_id and cl.course_platform_id is null','gi');
  definition:=regexp_replace(definition,'join public.classes cl on cl.id\s*=\s*l.class_id','join public.classes cl on cl.id=l.class_id and cl.course_platform_id is null','gi');
  execute definition;
end $$;

create function private.guard_course_projection() returns trigger language plpgsql set search_path='' as $$
declare row_json jsonb; cohort uuid;
begin
  if current_setting('aura.course_projection',true)='on' then return coalesce(new,old); end if;
  row_json:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if tg_table_name='classes' then
    if row_json->>'course_platform_id' is not null or (tg_op='UPDATE' and to_jsonb(old)->>'course_platform_id' is not null) then raise exception 'Edit this cohort through the course workspace so its timetable and finances stay synchronized'; end if;
  else
    cohort:=nullif(row_json->>'class_id','')::uuid;
    if cohort is null and row_json->>'class_subject_id' is not null then select class_id into cohort from public.class_subjects where id=(row_json->>'class_subject_id')::uuid; end if;
    if cohort is null and row_json->>'lesson_id' is not null then select class_id into cohort from public.lessons where id=(row_json->>'lesson_id')::uuid; end if;
    if exists(select 1 from public.classes where id=cohort and course_platform_id is not null) then raise exception 'Use the course workspace to edit this managed cohort'; end if;
  end if;
  return coalesce(new,old);
end $$;
revoke all on function private.guard_course_projection() from public,anon,authenticated;
do $$ declare t text; begin
 foreach t in array array['classes','lessons','class_enrollments','class_teachers','class_subjects','attendance','cohort_student_billing','subject_schedule_slots','teaching_assignments','cohort_teacher_payment_rates','lesson_teachers'] loop
  execute format('create trigger aa_course_projection_guard before insert or update or delete on public.%I for each row execute function private.guard_course_projection()',t);
 end loop;
end $$;

create function private.sync_course_projection(p_state jsonb,p_actor uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c jsonb; l jsonb; e jsonb; sub jsonb; a record; cid uuid; lid uuid; sid uuid; csid uuid; tid text; previous_flag text;
begin
  previous_flag:=current_setting('aura.course_projection',true);
  perform set_config('aura.course_projection','on',true);
  for c in select value from jsonb_array_elements(p_state->'courses') loop
    cid:=private.course_platform_uuid(c->>'id');
    insert into public.classes(id,course_platform_id,name,level,color,starts_on,ends_on,regular_ends_on,status,timezone,is_active)
    values(cid,c->>'id',c->>'name',coalesce(c->>'level',''),coalesce(c->>'color','#6366f1'),(c->>'start')::date,(c->>'end')::date,(c->>'end')::date,(c->>'status')::public.cohort_status,c->>'timezone',c->>'status'='active')
    on conflict(id) do update set name=excluded.name,level=excluded.level,color=excluded.color,starts_on=excluded.starts_on,ends_on=excluded.ends_on,regular_ends_on=excluded.regular_ends_on,status=excluded.status,timezone=excluded.timezone,is_active=excluded.is_active;
    for sub in select value from jsonb_array_elements(c->'subjects') loop
      select id into sid from public.subjects where lower(name)=lower(sub->>'name');
      if sid is null then insert into public.subjects(name) values(sub->>'name') returning id into sid; end if;
      csid:=private.course_platform_uuid((c->>'id')||'/'||(sub->>'id'));
      insert into public.class_subjects(id,class_id,subject_id) values(csid,cid,sid) on conflict(id) do update set subject_id=excluded.subject_id;
    end loop;
  end loop;
  for e in select jsonb_build_object('courseId',value->>'courseId','studentId',value->>'studentId','from',min(value->>'from'),'until',case when bool_or(value->>'until' is null) then null else max(value->>'until') end)
    from jsonb_array_elements(p_state->'enrollments') group by value->>'courseId',value->>'studentId' loop
    cid:=private.course_platform_uuid(e->>'courseId');
    insert into public.class_enrollments(class_id,student_id,enrolled_at,status,left_at)
    values(cid,(e->>'studentId')::uuid,(e->>'from')::date,'active',(e->>'until')::date)
    on conflict(class_id,student_id) do update set enrolled_at=excluded.enrolled_at,left_at=excluded.left_at;
  end loop;
  for l in select value from jsonb_array_elements(p_state->'sessions') loop
    cid:=private.course_platform_uuid(l->>'courseId'); lid:=private.course_platform_uuid(l->>'id');
    csid:=private.course_platform_uuid((l->>'courseId')||'/'||(l->>'subjectId'));
    select s.name into tid from public.class_subjects cs join public.subjects s on s.id=cs.subject_id where cs.id=csid;
    insert into public.lessons(id,class_id,class_subject_id,title,starts_at,duration_minutes,status)
    values(lid,cid,csid,coalesce(tid,'Lesson'),(l->>'startsAt')::timestamptz,(l->>'minutes')::integer,(case l->>'status' when 'delivered' then 'completed' when 'cancelled' then 'cancelled' else 'scheduled' end)::public.lesson_status)
    on conflict(id) do update set class_subject_id=excluded.class_subject_id,title=excluded.title,starts_at=excluded.starts_at,duration_minutes=excluded.duration_minutes,status=excluded.status;
    for tid in select jsonb_array_elements_text(l->'teachers') loop
      insert into public.class_teachers(class_id,teacher_id) values(cid,tid::uuid) on conflict(class_id,teacher_id) do nothing;
      insert into public.teaching_assignments(id,class_subject_id,teacher_id,starts_on,ends_on,hourly_rate,currency)
      values(private.course_platform_uuid((l->>'courseId')||'/'||(l->>'subjectId')||'/'||tid),csid,tid::uuid,(l->>'date')::date,(l->>'date')::date,0,'USD')
      on conflict(id) do update set starts_on=least(teaching_assignments.starts_on,excluded.starts_on),ends_on=greatest(teaching_assignments.ends_on,excluded.ends_on);
      insert into public.lesson_teachers(lesson_id,teacher_id,teaching_assignment_id,rate_snapshot,currency)
      values(lid,tid::uuid,private.course_platform_uuid((l->>'courseId')||'/'||(l->>'subjectId')||'/'||tid),0,'USD') on conflict(lesson_id,teacher_id) do nothing;
    end loop;
    insert into public.lesson_homework(lesson_id,student_id)
    select lid,(enrollment_item->>'studentId')::uuid from jsonb_array_elements(p_state->'enrollments') enrollment_item
    where enrollment_item->>'courseId'=l->>'courseId' and l->>'date'>=e->>'from' and (enrollment_item->>'until' is null or l->>'date'<e->>'until')
      and not exists(select 1 from jsonb_array_elements(enrollment_item->'pauses') p where l->>'date'>=p->>'from' and (p->>'until' is null or l->>'date'<p->>'until'))
    on conflict(lesson_id,student_id) do nothing;
    for a in select key,value from jsonb_each(coalesce(l->'attendance','{}'::jsonb)) loop
      insert into public.attendance(lesson_id,student_id,status,marked_by) values(lid,a.key::uuid,(a.value->>'status')::public.attendance_status,p_actor)
      on conflict(lesson_id,student_id) do update set status=excluded.status,marked_by=excluded.marked_by,marked_at=now() where attendance.status is distinct from excluded.status;
    end loop;
  end loop;
  perform set_config('aura.course_projection',coalesce(previous_flag,''),true);
end $$;
revoke all on function private.sync_course_projection(jsonb,uuid) from public,anon,authenticated;

-- Projection and authoritative records share one transaction and revision lock.
do $$ declare definition text; begin
 select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
 definition:=replace(definition,'  return next_revision;',E'  perform private.sync_course_projection(p_state,p_actor);\n  return next_revision;');
 execute definition;
end $$;

-- Delivery retries are independent of the saved calendar and ledger transaction.
create function private.deliver_course_updates() returns integer
language plpgsql security definer set search_path='' as $$
declare job record; c jsonb; delivered integer:=0;
begin
  perform 1 from private.course_platform_revision for update;
  for job in select id,data from private.course_platform_records where kind='outbox' and data->>'status'='pending' order by id for update loop
    begin
      select data into c from private.course_platform_records where kind='courses' and id=job.data->>'courseId';
      if c is null or c->>'status'='draft' then
        update private.course_platform_records set data=jsonb_set(data,'{status}','"superseded"') where kind='outbox' and id=job.id;
        continue;
      end if;
      -- Recipient eligibility and the latest course state are checked at delivery.
      insert into public.notifications(recipient_id,kind,event_key,title,body,target)
      select distinct p.id,'announcement','course-update/'||job.id,'Course updated',
        (c->>'name')||': your course details have changed. Open the course workspace to review the current timetable and account.',
        jsonb_build_object('view',case when p.role='student' then 'schedule' else 'classes' end)
      from public.profiles p where p.status='active' and (
        (p.role='student' and job.data->'studentIds' ? p.id::text)
        or (p.role='teacher' and job.data->'teacherIds' ? p.id::text)
      ) on conflict(recipient_id,event_key) do nothing;
      update private.course_platform_records set data=jsonb_set(jsonb_set(data,'{status}','"delivered"'),'{attempts}',to_jsonb(coalesce((data->>'attempts')::integer,0)+1)) where kind='outbox' and id=job.id;
      delivered:=delivered+1;
    exception when others then
      update private.course_platform_records set data=jsonb_set(data,'{attempts}',to_jsonb(coalesce((data->>'attempts')::integer,0)+1)) where kind='outbox' and id=job.id;
    end;
  end loop;
  return delivered;
end $$;
revoke all on function private.deliver_course_updates() from public,anon,authenticated;

-- A delivery job may finish after preview. Never reopen an already delivered job
-- when persisting that preview's otherwise unchanged outbox record.
do $$ declare definition text; begin
 select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
 definition:=replace(definition,'where course_platform_records.data is distinct from excluded.data;',
 'where course_platform_records.data is distinct from excluded.data and not (course_platform_records.kind=''outbox'' and course_platform_records.data->>''status''<>''pending'' and excluded.data->>''status''=''pending'');');
 execute definition;
end $$;

create function private.guard_course_person_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from private.course_platform_records where student_id=old.id or teacher_id=old.id or kind='sessions' and data->'teachers' ? old.id::text) then raise exception 'This account has course history. Deactivate it instead.'; end if;
 return old;
end $$;
revoke all on function private.guard_course_person_history() from public,anon,authenticated;
create trigger aa_course_person_history before delete on public.profiles for each row execute function private.guard_course_person_history();

create table private.course_maintenance (
 singleton boolean primary key default true check(singleton),
 token text not null default gen_random_uuid()::text||gen_random_uuid()::text,
 url text, last_attempt timestamptz, last_success timestamptz
);
insert into private.course_maintenance(singleton) values(true);
alter table private.course_maintenance enable row level security;
revoke all on private.course_maintenance from public,anon,authenticated;
create function public.configure_course_maintenance(p_url text) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_url !~ '^https://[a-z0-9]+[.]supabase[.]co$' then raise exception 'Invalid project URL'; end if;
 update private.course_maintenance set url=p_url;
end $$;
revoke all on function public.configure_course_maintenance(text) from public,anon,authenticated;
grant execute on function public.configure_course_maintenance(text) to service_role;
create function public.course_maintenance_snapshot(p_token text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.course_maintenance where token=p_token) then raise exception 'Invalid maintenance credential'; end if;
 return public.course_platform_snapshot();
end $$;
revoke all on function public.course_maintenance_snapshot(text) from public,anon,authenticated;
grant execute on function public.course_maintenance_snapshot(text) to service_role;
create function public.course_maintenance_complete(p_token text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.course_maintenance where token=p_token) then raise exception 'Invalid maintenance credential'; end if;
 update private.course_maintenance set last_success=now();
end $$;
revoke all on function public.course_maintenance_complete(text) from public,anon,authenticated;
grant execute on function public.course_maintenance_complete(text) to service_role;

-- Existing teaching tools can use projected relational identities, but a
-- historical cohort membership does not authorize another teacher's lessons.
create function private.course_lesson_visible(p_lesson uuid) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.lessons l join public.classes c on c.id=l.class_id where l.id=p_lesson and c.course_platform_id is not null)
 or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and (
  p.role='admin' or p.role='teacher' and exists(select 1 from private.course_platform_records r where r.kind='sessions' and private.course_platform_uuid(r.id)=p_lesson and r.data->'teachers' ? p.id::text)
  or p.role='student' and exists(select 1 from public.lessons l join public.classes c on c.id=l.class_id join private.course_platform_records e on e.kind='enrollments' and e.course_id=c.course_platform_id and e.student_id=p.id where l.id=p_lesson)
 ));
$$;
revoke all on function private.course_lesson_visible(uuid) from public,anon;
grant execute on function private.course_lesson_visible(uuid) to authenticated;
create policy course_lesson_scope on public.lessons as restrictive for select to authenticated using(private.course_lesson_visible(id));
create policy course_homework_scope on public.lesson_homework as restrictive for all to authenticated using(private.course_lesson_visible(lesson_id)) with check(private.course_lesson_visible(lesson_id));

-- Platform integration
select cron.schedule('aura-course-updates','*/5 * * * *','select private.deliver_course_updates()');

create extension if not exists pg_net with schema extensions;
create function private.request_course_maintenance() returns void language plpgsql security definer set search_path='' as $$
declare settings private.course_maintenance;
begin
 select * into settings from private.course_maintenance;
 if settings.url is null then return; end if;
 perform net.http_post(url:=settings.url||'/functions/v1/course-maintenance',headers:=jsonb_build_object('Content-Type','application/json','x-course-job-token',settings.token),body:='{}'::jsonb,timeout_milliseconds:=10000);
 update private.course_maintenance set last_attempt=now();
end $$;
revoke all on function private.request_course_maintenance() from public,anon,authenticated;
select cron.schedule('aura-course-maintenance','25 * * * *','select private.request_course_maintenance()');

-- All exam records are private. Authenticated RPCs expose role-filtered views.
create table private.live_exams (
 id uuid primary key, class_id uuid not null references public.classes(id),
 payload jsonb not null, ends_at timestamptz not null, expires_at timestamptz not null,
 cleanup_pending boolean not null default false
);
create table private.live_exam_events (
 id uuid primary key default gen_random_uuid(), exam_id uuid not null references private.live_exams(id) on delete cascade,
 at timestamptz not null default now(), actor uuid, source text not null, level text not null, code text not null
);
create index live_exam_events_exam_at on private.live_exam_events(exam_id,at);
alter table private.live_exams enable row level security;
alter table private.live_exam_events enable row level security;
revoke all on private.live_exams,private.live_exam_events from public,anon,authenticated;
create table private.live_exam_grants(exam_id uuid references private.live_exams(id) on delete cascade, actor uuid not null, primary key(exam_id,actor));
alter table private.live_exam_grants enable row level security;
revoke all on private.live_exam_grants from public,anon,authenticated;
create function private.exam_staff(c uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=auth.uid() and p.status='active' and
 (p.role='admin' or (p.role='teacher' and exists(select 1 from public.class_teachers t where t.class_id=c and t.teacher_id=p.id and t.status='active' and t.left_at is null))))
$$;
revoke all on function private.exam_staff(uuid) from public,anon,authenticated;
create function public.live_exam_api(p_action text,p_exam jsonb default null,p_id uuid default null,p_event jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.live_exams; who public.profiles; doc jsonb; result jsonb; cid uuid; roster jsonb; start_at timestamptz; finish_at timestamptz; n integer; state text;
begin
 select * into who from public.profiles where id=auth.uid() and status='active';
 if who.id is null then raise exception 'Active account required' using errcode='42501'; end if;
 if coalesce((auth.jwt()->'app_metadata'->>'lighthouse_audit')::boolean,false) and p_action<>'list' then raise exception 'Read-only account' using errcode='42501'; end if;
 if p_action='list' then
   select coalesce(jsonb_agg(q.doc order by q.doc->>'startsAt'),'[]') into result from (
    select case when private.exam_staff(e.class_id) then e.payload || jsonb_build_object('events',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'at',v.at,'source',v.source,'level',v.level,'code',v.code,'studentId',v.actor) order by v.at,v.id) from private.live_exam_events v where v.exam_id=e.id),'[]'))
    else (e.payload - 'teacherIds') || jsonb_build_object('students',(select jsonb_agg(s) from jsonb_array_elements(e.payload->'students') s where s->>'id'=who.id::text),'events','[]'::jsonb) end as doc
    from private.live_exams e where e.expires_at>now() and (private.exam_staff(e.class_id) or (who.role='student' and exists(select 1 from jsonb_array_elements(e.payload->'students') s where s->>'id'=who.id::text)))
   ) q; return result;
 end if;
 -- Serialize schedule and lifecycle changes across all staff and clients.
 perform pg_advisory_xact_lock(730104);
 if p_action='save' then
   if not (p_exam ?& array['id','classId','students','minutes','startsAt','title','fps','resolution','format']) then raise exception 'Missing exam settings'; end if;
   cid:=(p_exam->>'classId')::uuid;
   if not private.exam_staff(cid) then raise exception 'Cohort staff required' using errcode='42501'; end if;
   select * into r from private.live_exams where id=(p_exam->>'id')::uuid;
   if found and (not private.exam_staff(r.class_id) or r.payload->>'status'<>'scheduled') then raise exception 'Only scheduled exams can be edited'; end if;
   n:=jsonb_array_length(p_exam->'students');
   if n<1 or n>10 or (p_exam->>'minutes')::int not in (60,75,90) or p_exam->>'fps' not in ('20','30') or p_exam->>'resolution' not in ('720p','1080p') or p_exam->>'format' not in ('paper','computer') or length(trim(p_exam->>'title')) not between 1 and 120 or length(coalesce(p_exam->>'notices',''))>4000 then raise exception 'Invalid exam settings'; end if;
   select jsonb_agg(jsonb_build_object('id',p.id,'name',p.full_name)) into roster from public.profiles p where p.role='student' and p.status='active' and p.id in (select (s->>'id')::uuid from jsonb_array_elements(p_exam->'students') s);
   if coalesce(jsonb_array_length(roster),0)<>n then raise exception 'Choose distinct active students'; end if;
   start_at:=(p_exam->>'startsAt')::timestamptz; finish_at:=start_at+make_interval(mins=>(p_exam->>'minutes')::int);
   if start_at is null or finish_at<now() then raise exception 'Choose a future exam time'; end if;
   if exists(select 1 from (
      select at,sum(delta) over(order by at,delta rows unbounded preceding) as concurrent from (
       select start_at as at,1 as delta union all select finish_at,-1 union all
       select (e.payload->>'startsAt')::timestamptz,1 from private.live_exams e where e.id<>(p_exam->>'id')::uuid and e.payload->>'status' in ('scheduled','open') union all
       select e.ends_at,-1 from private.live_exams e where e.id<>(p_exam->>'id')::uuid and e.payload->>'status' in ('scheduled','open')
      ) points
   ) counts where at>=start_at and at<finish_at and concurrent>3) then raise exception 'Three exams already overlap this time'; end if;
   doc:=jsonb_build_object('id',(p_exam->>'id')::uuid,'classId',cid,'className',(select name from public.classes where id=cid),'teacherIds','[]'::jsonb,'students',roster,'title',trim(p_exam->>'title'),'startsAt',start_at,'minutes',(p_exam->>'minutes')::int,'resolution',p_exam->>'resolution','fps',(p_exam->>'fps')::int,'format',p_exam->>'format','notices',coalesce(p_exam->>'notices',''),'status','scheduled','events','[]'::jsonb);
   insert into private.live_exams values((doc->>'id')::uuid,cid,doc,finish_at,finish_at+interval '30 days',false) on conflict(id) do update set class_id=excluded.class_id,payload=excluded.payload,ends_at=excluded.ends_at,expires_at=excluded.expires_at;
   insert into private.live_exam_events(exam_id,actor,source,level,code) values((doc->>'id')::uuid,who.id,'session','info','EXAM_SAVED'); return doc;
 end if;
 select * into r from private.live_exams where id=p_id and expires_at>now() for update;
 if not found then raise exception 'Exam unavailable' using errcode='42501'; end if;
 if not private.exam_staff(r.class_id) and not (who.role='student' and exists(select 1 from jsonb_array_elements(r.payload->'students') s where s->>'id'=who.id::text)) then raise exception 'Exam access denied' using errcode='42501'; end if;
 if p_action='event' then
   if length(coalesce(p_event->>'code','')) not between 1 and 100 or p_event->>'code' !~ '^[A-Za-z0-9_]+$' or p_event->>'source' not in ('device','network') or p_event->>'level' not in ('info','error') then raise exception 'Invalid diagnostic'; end if;
   if (select count(*) from private.live_exam_events where exam_id=p_id and actor=who.id and at>now()-interval '1 minute')>=60 then raise exception 'Too many diagnostics'; end if;
   insert into private.live_exam_events(exam_id,actor,source,level,code) values(p_id,who.id,p_event->>'source',p_event->>'level',p_event->>'code'); return '{}'::jsonb;
 elsif p_action='token' then
   if r.payload->>'status'<>'open' or r.ends_at<=now() then raise exception 'Exam room is closed'; end if;
   insert into private.live_exam_grants values(p_id,who.id) on conflict do nothing;
   return jsonb_build_object('role',who.role,'identity',who.id,'endsAt',r.ends_at);
 elsif p_action='transition' then
   if not private.exam_staff(r.class_id) then raise exception 'Cohort staff required' using errcode='42501'; end if;
   state:=p_exam->>'status';
   if not ((r.payload->>'status'='scheduled' and state in ('open','cancelled')) or (r.payload->>'status'='open' and state='ended')) then raise exception 'Invalid exam transition'; end if;
   if state='open' then
    if r.ends_at<=now() then raise exception 'Scheduled exam time has passed'; end if;
    if (select count(*) from private.live_exams where payload->>'status'='open' and ends_at>now())>=3 then raise exception 'Three exam rooms already open'; end if;
   end if;
   doc:=r.payload || jsonb_build_object('status',state);
   if state<>'open' then doc:=doc||jsonb_build_object('endedAt',now()); end if;
   update private.live_exams set payload=doc,cleanup_pending=state<>'open',expires_at=case when state='open' then expires_at else now()+interval '30 days' end where id=p_id;
   insert into private.live_exam_events(exam_id,actor,source,level,code) values(p_id,who.id,'session','info','ROOM_'||upper(state)); return doc;
 end if;
 raise exception 'Unknown exam action';
end $$;
revoke all on function public.live_exam_api(text,jsonb,uuid,jsonb) from public,anon;
grant execute on function public.live_exam_api(text,jsonb,uuid,jsonb) to authenticated;

-- Service-only cleanup queue; completed rooms are retried until media cleanup succeeds.
create function public.live_exam_cleanup(p_ack uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_ack is not null then update private.live_exams set cleanup_pending=false where id=p_ack; end if;
 update private.live_exams set payload=payload||jsonb_build_object('status','ended','endedAt',ends_at),cleanup_pending=true where payload->>'status'='open' and ends_at<=now();
 delete from private.live_exams where expires_at<now() and not cleanup_pending;
 return coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'closing',e.cleanup_pending,'issued',coalesce((select jsonb_agg(actor) from private.live_exam_grants where exam_id=e.id),'[]'), 'allowed',coalesce((select jsonb_agg(p.id) from public.profiles p where p.status='active' and (p.role='admin' or (p.role='teacher' and exists(select 1 from public.class_teachers t where t.class_id=e.class_id and t.teacher_id=p.id and t.status='active' and t.left_at is null)) or (p.role='student' and exists(select 1 from jsonb_array_elements(e.payload->'students') s where s->>'id'=p.id::text)))),'[]'))) from private.live_exams e where cleanup_pending or payload->>'status'='open'),'[]');
end $$;
revoke all on function public.live_exam_cleanup(uuid) from public,anon,authenticated;
grant execute on function public.live_exam_cleanup(uuid) to service_role;
-- Independent database expiry and retention even when clients are absent.
select cron.schedule('live-exam-expiry','* * * * *', $job$select public.live_exam_cleanup();$job$);
create table private.exam_job_config (id boolean primary key default true check(id), url text not null, token text not null default (gen_random_uuid()::text||gen_random_uuid()::text));
alter table private.exam_job_config enable row level security;
revoke all on private.exam_job_config from public,anon,authenticated;
create function public.exam_job_check(p_token text) returns boolean language sql security definer set search_path='' as $$select exists(select 1 from private.exam_job_config where token=p_token)$$;
revoke all on function public.exam_job_check(text) from public,anon,authenticated;
grant execute on function public.exam_job_check(text) to service_role;
select cron.schedule('live-exam-media-cleanup','* * * * *',$job$select net.http_post(url:=url,headers:=jsonb_build_object('Content-Type','application/json','x-exam-job',token),body:='{"action":"maintenance"}'::jsonb) from private.exam_job_config;$job$);

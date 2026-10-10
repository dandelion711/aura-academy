-- Answers have no student identity or link to the private completion receipts.
-- Existing identified submissions are converted before the old table is removed.
alter table public.teacher_evaluations set schema private;
alter table private.teacher_evaluations rename to legacy_teacher_evaluations;
revoke all on private.legacy_teacher_evaluations from public,anon,authenticated;

create table private.teacher_evaluation_receipts (
 class_id uuid not null,
 student_id uuid not null,
 component text not null check (component in ('midterm','final')),
 primary key(class_id,student_id,component),
 foreign key(class_id,student_id) references public.course_assessments(class_id,student_id) on delete cascade
);
create index teacher_evaluation_receipts_student_idx on private.teacher_evaluation_receipts(student_id);
alter table private.teacher_evaluation_receipts enable row level security;
revoke all on private.teacher_evaluation_receipts from public,anon,authenticated;

create table private.teacher_evaluation_courses (
 class_id uuid primary key references public.classes(id) on delete cascade,
 course_code text not null unique check (course_code ~ '^[A-Z0-9]{5}$'),
 submission_count bigint not null default 0 check(submission_count>=0)
);
alter table private.teacher_evaluation_courses enable row level security;
revoke all on private.teacher_evaluation_courses from public,anon,authenticated;

create table public.teacher_evaluations (
 id uuid primary key default gen_random_uuid(),
 evaluation_id text not null unique check(evaluation_id ~ '^[0-9]{2,}-[A-Z0-9]{5}$'),
 class_id uuid not null references public.classes(id) on delete cascade,
 component text not null check (component in ('midterm','final')),
 submission_number bigint not null check(submission_number>0),
 submitted_on date not null default ((now() at time zone 'Asia/Dubai')::date),
 attitude numeric not null check (attitude between 0 and 20 and attitude=trunc(attitude)),
 content numeric not null check (content between 0 and 20 and content=trunc(content)),
 methodology numeric not null check (methodology between 0 and 40 and methodology=trunc(methodology)),
 results numeric not null check (results between 0 and 20 and results=trunc(results)),
 liked text not null default '' check(length(liked)<=4000),
 improvements text not null default '' check(length(improvements)<=4000),
 unique(class_id,submission_number)
);
alter table public.teacher_evaluations enable row level security;
revoke all on public.teacher_evaluations from public,anon,authenticated;
grant select on public.teacher_evaluations to authenticated;
create policy anonymous_evaluation_admin_read on public.teacher_evaluations for select to authenticated
 using ((select private.certificate_role())='admin');

-- Only the privileged submission transaction and migrations can insert answers.
-- Lock the per-course counter to assign an ordered, unique ID even during parallel submissions.
create function private.assign_anonymous_evaluation_id() returns trigger
language plpgsql security invoker set search_path='' as $$
declare code text; ordinal bigint; alphabet text:='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
begin
 if not exists(select 1 from private.teacher_evaluation_courses where class_id=new.class_id) then
  loop
   select string_agg(substr(alphabet,1+(get_byte(uuid_send(gen_random_uuid()),i)%36),1),'')
    into code from generate_series(0,4) i;
   begin
    insert into private.teacher_evaluation_courses(class_id,course_code) values(new.class_id,code)
     on conflict(class_id) do nothing;
    exit;
   exception when unique_violation then null;
   end;
  end loop;
 end if;
 update private.teacher_evaluation_courses set submission_count=submission_count+1
 where class_id=new.class_id returning submission_count,course_code into ordinal,code;
 new.submission_number:=ordinal;
 new.evaluation_id:=lpad(ordinal::text,greatest(2,length(ordinal::text)),'0') || '-' || code;
 return new;
end $$;
revoke all on function private.assign_anonymous_evaluation_id() from public,anon,authenticated;
create trigger assign_anonymous_evaluation_id before insert on public.teacher_evaluations
 for each row execute function private.assign_anonymous_evaluation_id();

insert into private.teacher_evaluation_receipts(class_id,student_id,component)
 select class_id,student_id,component from private.legacy_teacher_evaluations;
insert into public.teacher_evaluations(class_id,component,submitted_on,attitude,content,methodology,results,liked,improvements)
 select class_id,component,(submitted_at at time zone 'Asia/Dubai')::date,attitude,content,methodology,results,liked,improvements
 from private.legacy_teacher_evaluations order by submitted_at,class_id,student_id,component;

create or replace function private.exam_evaluation_unlocked(course uuid, student uuid, exam text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and private.certificate_role() is not null
 and (private.certificate_role() in ('teacher','admin') or student=auth.uid())
 and exists(select 1 from public.course_assessments a where a.class_id=course and a.student_id=student
 and (case exam when 'midterm' then not a.midterm_evaluation_required
 when 'final' then not a.final_evaluation_required else false end
 or exists(select 1 from private.teacher_evaluation_receipts e where e.class_id=course and e.student_id=student and e.component=exam)))
$$;
revoke all on function private.exam_evaluation_unlocked(uuid,uuid,text) from public,anon;
grant execute on function private.exam_evaluation_unlocked(uuid,uuid,text) to authenticated;

create or replace function private.student_course_assessments(p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or private.certificate_role() is distinct from 'student' then
  raise exception 'Active student account required';
 end if;
 select coalesce(jsonb_agg(record order by class_id,student_id),'[]'::jsonb) into result from (
  select a.class_id,a.student_id,
   (to_jsonb(a) - 'updated_at' - 'midterm_evaluation_waiver_confirmed') || jsonb_build_object(
    'class_name',(select name from public.classes c where c.id=a.class_id),
    'midterm_score',case when m.unlocked then a.midterm_score else null end,
    'midterm_url',case when m.unlocked then a.midterm_url else '' end,
    'final_score',case when f.unlocked then a.final_score else null end,
    'final_url',case when f.unlocked then a.final_url else '' end,
    'feedback',case when m.unlocked and f.unlocked then a.feedback else '' end,
    'midterm_available',a.midterm_score is not null or a.midterm_url<>'',
    'final_available',a.final_score is not null or a.final_url<>'',
    'midterm_evaluation_completed',exists(select 1 from private.teacher_evaluation_receipts e where e.class_id=a.class_id and e.student_id=a.student_id and e.component='midterm'),
    'final_evaluation_completed',exists(select 1 from private.teacher_evaluation_receipts e where e.class_id=a.class_id and e.student_id=a.student_id and e.component='final')
   ) as record
  from public.course_assessments a
  cross join lateral (select private.exam_evaluation_unlocked(a.class_id,a.student_id,'midterm') as unlocked) m
  cross join lateral (select private.exam_evaluation_unlocked(a.class_id,a.student_id,'final') as unlocked) f
  where a.student_id=auth.uid()
  order by a.class_id,a.student_id limit 500 offset greatest(coalesce(p_offset,0),0)
 ) records;
 return result;
end $$;
revoke all on function private.student_course_assessments(integer) from public,anon;
grant execute on function private.student_course_assessments(integer) to authenticated;
create or replace function public.student_course_assessments(p_offset integer default 0) returns jsonb
language sql stable security invoker set search_path='' as $$select private.student_course_assessments(p_offset)$$;
revoke all on function public.student_course_assessments(integer) from public,anon;
grant execute on function public.student_course_assessments(integer) to authenticated;

create or replace function private.notify_teacher_evaluation_required() returns trigger
language plpgsql security definer set search_path='' as $$
declare exam text; pending boolean; event text; course_name text;
begin
 if auth.uid() is null or private.certificate_role() is null then return new; end if;
 if private.certificate_role() not in ('teacher','admin') then return new; end if;
 select name into course_name from public.classes where id=new.class_id;
 foreach exam in array array['midterm','final'] loop
  event := 'teacher-evaluation/' || new.class_id || '/' || exam;
  pending := case exam
   when 'midterm' then new.midterm_evaluation_required and (new.midterm_score is not null or new.midterm_url<>'')
   else new.final_evaluation_required and (new.final_score is not null or new.final_url<>'') end
   and not exists(select 1 from private.teacher_evaluation_receipts e where
     e.class_id=new.class_id and e.student_id=new.student_id and e.component=exam);
  if pending and exists(select 1 from public.profiles where id=new.student_id and role='student' and status='active') then
   insert into public.notifications(recipient_id,kind,event_key,title,body,target)
   values(new.student_id,'teacher_evaluation',event,'Please evaluate your teacher',
    'Complete the teacher evaluation to view your exam result.',
    jsonb_build_object('view','performance','cohort',new.class_id,'evaluation',exam,'course_name',course_name))
   on conflict(recipient_id,event_key) do update set
    resolved_at=null,read_at=null,created_at=now(),target=excluded.target
    where public.notifications.resolved_at is not null;
  else
   update public.notifications set resolved_at=now()
    where recipient_id=new.student_id and event_key=event and resolved_at is null;
  end if;
 end loop;
 return new;
end $$;
revoke all on function private.notify_teacher_evaluation_required() from public,anon,authenticated;

create function private.submit_teacher_evaluation(p_class uuid,p_component text,p_attitude numeric,p_content numeric,p_methodology numeric,p_results numeric,p_liked text default '',p_improvements text default '')
returns void language plpgsql security definer set search_path='' as $$
declare a public.course_assessments%rowtype; actor uuid:=auth.uid();
begin
 if actor is null or private.certificate_role() is distinct from 'student' then raise exception 'Active student account required'; end if;
 -- This also serializes notifications and repeated submissions for the same exam.
 select * into a from public.course_assessments where class_id=p_class and student_id=actor for update;
 if not found then raise exception 'This exam is not available for evaluation'; end if;
 if exists(select 1 from private.teacher_evaluation_receipts where class_id=p_class and student_id=actor and component=p_component) then return; end if;
 if not coalesce(case p_component
  when 'midterm' then a.midterm_evaluation_required and (a.midterm_score is not null or a.midterm_url<>'')
  when 'final' then a.final_evaluation_required and (a.final_score is not null or a.final_url<>'')
  else false end,false) then raise exception 'This exam is not available for evaluation'; end if;
 insert into public.teacher_evaluations(class_id,component,attitude,content,methodology,results,liked,improvements)
  values(p_class,p_component,p_attitude,p_content,p_methodology,p_results,coalesce(p_liked,''),coalesce(p_improvements,''));
 -- There is deliberately no response ID or submission timestamp in this receipt.
 insert into private.teacher_evaluation_receipts(class_id,student_id,component) values(p_class,actor,p_component);
 update public.notifications set resolved_at=now()
  where recipient_id=actor and event_key='teacher-evaluation/' || p_class || '/' || p_component and resolved_at is null;
end $$;
revoke all on function private.submit_teacher_evaluation(uuid,text,numeric,numeric,numeric,numeric,text,text) from public,anon;
grant execute on function private.submit_teacher_evaluation(uuid,text,numeric,numeric,numeric,numeric,text,text) to authenticated;
create function public.submit_teacher_evaluation(p_class uuid,p_component text,p_attitude numeric,p_content numeric,p_methodology numeric,p_results numeric,p_liked text default '',p_improvements text default '')
returns void language sql security invoker set search_path='' as $$
 select private.submit_teacher_evaluation(p_class,p_component,p_attitude,p_content,p_methodology,p_results,p_liked,p_improvements)
$$;
revoke all on function public.submit_teacher_evaluation(uuid,text,numeric,numeric,numeric,numeric,text,text) from public,anon;
grant execute on function public.submit_teacher_evaluation(uuid,text,numeric,numeric,numeric,numeric,text,text) to authenticated;

-- Staff can check whether an exam is unlocked without accessing any answers.
create function private.staff_course_assessments(p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or private.certificate_role() is null or private.certificate_role() not in ('teacher','admin') then raise exception 'Staff access required'; end if;
 select coalesce(jsonb_agg(record order by class_id,student_id),'[]'::jsonb) into result from (
  select a.class_id,a.student_id,to_jsonb(a) || jsonb_build_object(
   'midterm_evaluation_completed',exists(select 1 from private.teacher_evaluation_receipts e where e.class_id=a.class_id and e.student_id=a.student_id and e.component='midterm'),
   'final_evaluation_completed',exists(select 1 from private.teacher_evaluation_receipts e where e.class_id=a.class_id and e.student_id=a.student_id and e.component='final')
  ) as record from public.course_assessments a order by a.class_id,a.student_id limit 500 offset greatest(coalesce(p_offset,0),0)
 ) records;
 return result;
end $$;
revoke all on function private.staff_course_assessments(integer) from public,anon;
grant execute on function private.staff_course_assessments(integer) to authenticated;
create function public.staff_course_assessments(p_offset integer default 0) returns jsonb
language sql stable security invoker set search_path='' as $$select private.staff_course_assessments(p_offset)$$;
revoke all on function public.staff_course_assessments(integer) from public,anon;
grant execute on function public.staff_course_assessments(integer) to authenticated;

-- Remove all identified answer storage and its former access/notification hooks.
drop table private.legacy_teacher_evaluations;
drop function private.can_submit_teacher_evaluation(uuid,uuid,text);
drop function private.lock_teacher_evaluation_assessment();
drop function private.resolve_teacher_evaluation_notification();

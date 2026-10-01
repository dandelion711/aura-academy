-- A report belongs to one student, cohort and completed month. Null cohort IDs
-- identify immutable legacy combined reports retained for existing links.
alter table public.monthly_reports add column class_id uuid references public.classes(id) on delete restrict;
alter table public.monthly_reports drop constraint monthly_reports_student_id_period_start_key;
alter table public.monthly_reports add constraint monthly_reports_student_cohort_month_key unique(student_id,class_id,period_start);
create index monthly_reports_class_idx on public.monthly_reports(class_id);

-- Copy the cohort portions of historical reports without altering original
-- snapshots, notification destinations, timestamps, or draft/submission state.
do $$
declare old_report public.monthly_reports; cohort uuid; new_report uuid; checklist jsonb;
begin
 for old_report in select * from public.monthly_reports where class_id is null loop
  for cohort in
   select distinct (item->>'class_id')::uuid from (
    select value item from jsonb_array_elements(old_report.required_subjects)
    union all
    select item from public.monthly_report_versions v cross join lateral jsonb_array_elements(v.snapshot->'subjects') item where v.report_id=old_report.id
   ) subjects join public.classes c on c.id=(item->>'class_id')::uuid
  loop
   select coalesce(jsonb_agg(item),'[]'::jsonb) into checklist from jsonb_array_elements(old_report.required_subjects) item where (item->>'class_id')::uuid=cohort;
   insert into public.monthly_reports(student_id,class_id,period_start,required_subjects,created_at)
   values(old_report.student_id,cohort,old_report.period_start,checklist,old_report.created_at) returning id into new_report;
   insert into public.monthly_report_versions(report_id,revision,snapshot,published_at)
   select new_report,v.revision,v.snapshot || jsonb_build_object('class_id',cohort,'class_name',coalesce(s.subjects->0->>'class_name',(select name from public.classes where id=cohort)),'source_report_id',old_report.id,'withdrawn',jsonb_array_length(s.subjects)=0,'subjects',s.subjects),v.published_at
   from public.monthly_report_versions v cross join lateral (
    select coalesce(jsonb_agg(item order by ordinal),'[]'::jsonb) subjects from jsonb_array_elements(v.snapshot->'subjects') with ordinality x(item,ordinal) where (item->>'class_id')::uuid=cohort
   ) s where v.report_id=old_report.id and v.revision >= (
    select min(first_version.revision) from public.monthly_report_versions first_version
    where first_version.report_id=old_report.id and exists(select 1 from jsonb_array_elements(first_version.snapshot->'subjects') subject where (subject->>'class_id')::uuid=cohort)
   );
   update public.monthly_reports set revision=coalesce((select max(revision) from public.monthly_report_versions where report_id=new_report),0),
    published_at=(select max(published_at) from public.monthly_report_versions where report_id=new_report) where id=new_report;
  end loop;
 end loop;
end $$;

-- Managed courses use authoritative session dates and every enrollment period,
-- including pauses. Legacy courses use actual lesson/enrollment timestamps.
create or replace function private.report_subjects(p_student uuid,p_period date)
returns jsonb language sql stable security definer set search_path='' as $$
 with eligible as (
  select distinct cs.id,cs.class_id
  from public.classes c join public.class_subjects cs on cs.class_id=c.id
  join private.course_platform_records l on l.kind='sessions' and l.course_id=c.course_platform_id
   and cs.id=private.course_platform_uuid(c.course_platform_id||'/'||(l.data->>'subjectId'))
  where c.status<>'draft' and l.data->>'status'<>'cancelled'
   and (l.data->>'date')::date>=p_period and (l.data->>'date')::date<(p_period+interval '1 month')::date
   and exists(select 1 from private.course_platform_records e where e.kind='enrollments' and e.course_id=c.course_platform_id and e.student_id=p_student
    and e.data->>'from'<=l.data->>'date' and (e.data->>'until' is null or e.data->>'until'>l.data->>'date')
    and not exists(select 1 from jsonb_array_elements(coalesce(e.data->'pauses','[]'::jsonb)) pause
     where pause->>'from'<=l.data->>'date' and (pause->>'until' is null or pause->>'until'>l.data->>'date')))
  union
  select distinct cs.id,cs.class_id from public.classes c join public.class_subjects cs on cs.class_id=c.id
  join public.lessons l on l.class_subject_id=cs.id join public.class_enrollments e on e.class_id=c.id and e.student_id=p_student
  where c.course_platform_id is null and c.status<>'draft' and l.status<>'cancelled'
   and (l.starts_at at time zone c.timezone)::date>=p_period and (l.starts_at at time zone c.timezone)::date<(p_period+interval '1 month')::date
   and e.enrolled_at<=l.starts_at and (e.left_at is null or e.left_at>l.starts_at) and (e.status='active' or e.left_at is not null)
   and not exists(select 1 from private.student_billing_pauses pause where pause.class_id=c.id and pause.student_id=p_student and pause.paused_at<=l.starts_at and pause.resumed_at>l.starts_at)
 )
 select coalesce(jsonb_agg(jsonb_build_object('subject_id',cs.id,'class_id',c.id,'subject_name',s.name,'class_name',c.name) order by c.name,s.name,cs.id),'[]'::jsonb)
 from eligible e join public.class_subjects cs on cs.id=e.id join public.classes c on c.id=e.class_id join public.subjects s on s.id=cs.subject_id;
$$;

create function private.cohort_report_subjects(p_student uuid,p_period date,p_class uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(item),'[]'::jsonb) from jsonb_array_elements(private.report_subjects(p_student,p_period)) item where (item->>'class_id')::uuid=p_class;
$$;
revoke all on function private.cohort_report_subjects(uuid,date,uuid) from public,anon,authenticated;

create or replace function private.publish_complete_report(p_report uuid)
returns void language plpgsql security definer set search_path='' as $$
declare r public.monthly_reports; subjects jsonb; version_id uuid; cohort_name text;
begin
 select * into r from public.monthly_reports where id=p_report for update;
 if not found or r.class_id is null or (jsonb_array_length(r.required_subjects)=0 and r.revision=0) then return; end if;
 if exists(select 1 from jsonb_array_elements(r.required_subjects) item
  left join public.subject_performance p on p.class_subject_id=(item->>'subject_id')::uuid and p.student_id=r.student_id and p.period_start=r.period_start
  where p.submitted_at is null or (item->>'class_id')::uuid is distinct from r.class_id) then return; end if;
 select coalesce(jsonb_agg(item || jsonb_build_object('score',p.score,'note',coalesce(p.note,''),'teacher_name',coalesce(teacher.full_name,'Aura University')) order by item->>'subject_name',item->>'subject_id'),'[]'::jsonb)
 into subjects from jsonb_array_elements(r.required_subjects) item
 join public.subject_performance p on p.class_subject_id=(item->>'subject_id')::uuid and p.student_id=r.student_id and p.period_start=r.period_start
 left join public.profiles teacher on teacher.id=p.submitted_by;
 if exists(select 1 from public.monthly_report_versions where report_id=r.id and revision=r.revision and snapshot->'subjects'=subjects) then return; end if;
 select name into cohort_name from public.classes where id=r.class_id;
 insert into public.monthly_report_versions(report_id,revision,snapshot) values(r.id,r.revision+1,
  jsonb_build_object('month',to_char(r.period_start,'YYYY-MM'),'class_id',r.class_id,'class_name',cohort_name,'withdrawn',jsonb_array_length(subjects)=0,'subjects',subjects)) returning id into version_id;
 update public.monthly_reports set revision=r.revision+1,published_at=now() where id=r.id;
 insert into public.notifications(recipient_id,kind,event_key,title,body,target)
 values(r.student_id,'monthly_report','report:'||version_id,
  case when r.revision=0 then 'Your monthly report is ready' else 'Your monthly report has been updated' end,
  cohort_name||' · '||to_char(r.period_start,'FMMonth YYYY')||case when jsonb_array_length(subjects)=0 then ' · No evaluation is required for this month.' else ' · All '||jsonb_array_length(r.required_subjects)||' subject evaluations submitted.' end,
  jsonb_build_object('view','performance','cohort',r.class_id,'report',version_id)) on conflict(recipient_id,event_key) do nothing;
end $$;

create or replace function private.save_subject_evaluation(p_subject uuid,p_student uuid,p_period date,p_score numeric,p_note text,p_submit boolean)
returns void language plpgsql security definer set search_path='' as $$
declare r public.monthly_reports; cohort uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and status='active') or not private.is_teacher_of_subject(p_subject) then raise exception 'Not authorized to evaluate this subject'; end if;
 if p_period is null or extract(day from p_period)<>1 or p_period>=date_trunc('month',now() at time zone 'Asia/Dubai')::date
  or p_score is null or p_score<0 or p_score>100 or p_score='NaN'::numeric or p_submit is null then raise exception 'A completed month and a score from 0 to 100 are required'; end if;
 if not exists(select 1 from public.profiles where id=p_student and role='student') then raise exception 'Student not found'; end if;
 select class_id into cohort from public.class_subjects where id=p_subject;
 insert into public.monthly_reports(student_id,class_id,period_start,required_subjects)
 values(p_student,cohort,p_period,private.cohort_report_subjects(p_student,p_period,cohort)) on conflict(student_id,class_id,period_start) do nothing;
 select * into r from public.monthly_reports where student_id=p_student and class_id=cohort and period_start=p_period for update;
 if not exists(select 1 from jsonb_array_elements(r.required_subjects) item where item->>'subject_id'=p_subject::text) then raise exception 'Subject is not on this monthly report. Ask an administrator to reconcile the checklist.'; end if;
 insert into public.subject_performance(class_subject_id,student_id,period_start,score,note,updated_by,updated_at,submitted_at,submitted_by)
 values(p_subject,p_student,p_period,p_score,nullif(btrim(p_note),''),auth.uid(),now(),case when p_submit then now() end,case when p_submit then auth.uid() end)
 on conflict(class_subject_id,student_id,period_start) do update set score=excluded.score,note=excluded.note,updated_by=excluded.updated_by,updated_at=excluded.updated_at,submitted_at=excluded.submitted_at,submitted_by=excluded.submitted_by;
 if p_submit then perform private.publish_complete_report(r.id); end if;
end $$;

create or replace function private.monthly_report_progress(p_period date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or private.current_user_role() not in ('teacher','admin') or not exists(select 1 from public.profiles where id=auth.uid() and status='active') then raise exception 'Staff access required'; end if;
 if p_period is null or extract(day from p_period)<>1 or p_period>=date_trunc('month',now() at time zone 'Asia/Dubai')::date then raise exception 'A completed month is required'; end if;
 with students as materialized (
  select p.id,p.full_name,private.report_subjects(p.id,p_period) eligible from public.profiles p where p.role='student'
   and (private.current_user_role()='admin' or exists(select 1 from public.class_enrollments enrollment join public.class_subjects cs on cs.class_id=enrollment.class_id where enrollment.student_id=p.id and private.is_teacher_of_subject(cs.id)))
 ), pairs as (
  select s.id student_id,(item->>'class_id')::uuid class_id from students s cross join lateral jsonb_array_elements(s.eligible) item
  union select r.student_id,r.class_id from public.monthly_reports r join students s on s.id=r.student_id where r.period_start=p_period and r.class_id is not null
 ), entries as (
  select s.*,c.id class_id,c.name class_name,r.id report_id,r.revision,r.published_at,
   coalesce(r.required_subjects,(select coalesce(jsonb_agg(item),'[]'::jsonb) from jsonb_array_elements(s.eligible) item where (item->>'class_id')::uuid=c.id)) required,
   (select coalesce(jsonb_agg(item),'[]'::jsonb) from jsonb_array_elements(s.eligible) item where (item->>'class_id')::uuid=c.id) current_subjects
  from pairs pair join students s on s.id=pair.student_id join public.classes c on c.id=pair.class_id
  left join public.monthly_reports r on r.student_id=s.id and r.class_id=c.id and r.period_start=p_period
  where private.current_user_role()='admin' or exists(select 1 from public.class_subjects cs where cs.class_id=c.id and private.is_teacher_of_subject(cs.id))
 )
 select coalesce(jsonb_agg(jsonb_build_object('student_id',e.id,'student_name',e.full_name,'class_id',e.class_id,'class_name',e.class_name,
  'report_id',e.report_id,'revision',coalesce(e.revision,0),'published_at',e.published_at,'current_subjects',e.current_subjects,
  'subjects',(select coalesce(jsonb_agg(item||jsonb_build_object('submitted',p.submitted_at is not null,'can_edit',private.is_teacher_of_subject((item->>'subject_id')::uuid))),'[]'::jsonb)
   from jsonb_array_elements(e.required) item left join public.subject_performance p on p.class_subject_id=(item->>'subject_id')::uuid and p.student_id=e.id and p.period_start=p_period)) order by e.class_name,e.full_name,e.id),'[]'::jsonb)
 into result from entries e;
 return result;
end $$;

create or replace function private.reconcile_monthly_report(p_report uuid,p_subjects uuid[],p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.monthly_reports; subjects jsonb;
begin
 if auth.uid() is null or private.current_user_role()<>'admin' or not exists(select 1 from public.profiles where id=auth.uid() and status='active') then raise exception 'Administrator access required'; end if;
 if coalesce(length(btrim(p_reason)),0)=0 or p_subjects is null then raise exception 'Select required subjects and give a reason'; end if;
 select * into r from public.monthly_reports where id=p_report for update;
 if not found then raise exception 'Report not found'; end if;
 if r.class_id is null then raise exception 'This combined report is preserved as history. Open the cohort report instead.'; end if;
 select coalesce(jsonb_agg(item order by item->>'subject_name',item->>'subject_id'),'[]'::jsonb) into subjects from (
  select distinct on(item->>'subject_id') item from jsonb_array_elements(r.required_subjects||private.cohort_report_subjects(r.student_id,r.period_start,r.class_id)) item
  where (item->>'subject_id')::uuid=any(p_subjects) and (item->>'class_id')::uuid=r.class_id
 ) allowed;
 if jsonb_array_length(subjects)<>cardinality(p_subjects) then raise exception 'Invalid or duplicate subject selection'; end if;
 -- Clearing an unneeded draft removes missing work. Clearing a published report
 -- publishes an empty revision, withdrawing its scores without deleting history.
 insert into public.monthly_report_reconciliations(report_id,previous_subjects,required_subjects,reason,changed_by) values(r.id,r.required_subjects,subjects,btrim(p_reason),auth.uid());
 update public.monthly_reports set required_subjects=subjects where id=r.id;
 perform private.publish_complete_report(r.id);
end $$;

create view public.cohort_report_versions with(security_invoker=true) as
 select v.*,r.class_id,r.student_id,coalesce(v.snapshot->>'class_name',v.snapshot->'subjects'->0->>'class_name') class_name,(v.revision=r.revision) is_latest
 from public.monthly_report_versions v join public.monthly_reports r on r.id=v.report_id where r.class_id is not null;
revoke all on public.cohort_report_versions from public,anon,authenticated;
grant select on public.cohort_report_versions to authenticated;

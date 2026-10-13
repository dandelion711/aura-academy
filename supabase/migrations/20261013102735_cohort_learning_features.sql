-- Cohort scoring choices default to the historical all-enabled behavior.
-- Attendance/homework activities and their billing consequences remain independent.
alter table public.classes add column learning_features jsonb not null default '{"classwork":true,"homework":true,"attendance":true,"exams":true}'::jsonb
 check ((jsonb_typeof(learning_features)='object'
  and learning_features - array['classwork','homework','attendance','exams'] = '{}'::jsonb
  and jsonb_typeof(learning_features->'classwork')='boolean'
  and jsonb_typeof(learning_features->'homework')='boolean'
  and jsonb_typeof(learning_features->'attendance')='boolean'
  and jsonb_typeof(learning_features->'exams')='boolean') is true);

-- Choices cannot be silently changed after creation, including through direct writes.
create function private.guard_class_learning_features() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.learning_features is distinct from old.learning_features then
  raise exception 'Cohort scoring options are fixed at creation';
 end if;
 return new;
end $$;
revoke all on function private.guard_class_learning_features() from public,anon,authenticated;
create trigger guard_class_learning_features before update on public.classes
 for each row execute function private.guard_class_learning_features();

-- Restrict teacher creation commands in the database as well as the shared engine.
do $$ declare definition text; before text := $old$'dueDays','payExcusedStudents']$old$; begin
 select pg_get_functiondef('private.teacher_cohort_command_allowed(uuid,jsonb,jsonb)'::regprocedure) into definition;
 if strpos(definition,before)=0 then raise exception 'Teacher creation fields changed; review migration'; end if;
 execute replace(definition,before,$new$'dueDays','payExcusedStudents','learningFeatures']$new$);
end $$;

-- The service-only commit checks both state shape and the reviewed creation command.
-- Existing snapshots may omit learningFeatures; omission always means all enabled.
do $$ declare definition text; marker text := '  if current_revision<>p_expected'; begin
 select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
 if strpos(definition,marker)=0 then raise exception 'Course commit changed; review migration'; end if;
 execute replace(definition,marker,$guard$
  if exists(select 1 from jsonb_array_elements(p_state->'courses') c where c ? 'learningFeatures' and
   (jsonb_typeof(c->'learningFeatures')='object'
    and (c->'learningFeatures') - array['classwork','homework','attendance','exams'] = '{}'::jsonb
    and jsonb_typeof(c->'learningFeatures'->'classwork')='boolean'
    and jsonb_typeof(c->'learningFeatures'->'homework')='boolean'
    and jsonb_typeof(c->'learningFeatures'->'attendance')='boolean'
    and jsonb_typeof(c->'learningFeatures'->'exams')='boolean') is distinct from true)
   then raise exception 'Choose valid cohort scoring options'; end if;
  if exists(select 1 from jsonb_array_elements(p_state->'courses') c
   join private.course_platform_records r on r.kind='courses' and r.id=c->>'id'
   where coalesce(c->'learningFeatures','{"classwork":true,"homework":true,"attendance":true,"exams":true}'::jsonb) is distinct from coalesce(r.data->'learningFeatures','{"classwork":true,"homework":true,"attendance":true,"exams":true}'::jsonb))
   then raise exception 'Cohort scoring options are fixed at creation'; end if;
  if exists(select 1 from jsonb_array_elements(p_state->'courses') c
   where not exists(select 1 from private.course_platform_records r where r.kind='courses' and r.id=c->>'id')
   and not exists(select 1 from jsonb_array_elements(p_state->'audit') a where a->'command'->>'type'='course.create'
    and coalesce(a->'command'->'data'->>'id',a->'command'->>'id')=c->>'id'
    and coalesce(a->'command'->'data'->'learningFeatures','{"classwork":true,"homework":true,"attendance":true,"exams":true}'::jsonb)=coalesce(c->'learningFeatures','{"classwork":true,"homework":true,"attendance":true,"exams":true}'::jsonb)))
   then raise exception 'Cohort scoring options must match the creation command'; end if;
$guard$||marker);
end $$;

-- Persist an explicit course language in relational progress records.
-- Historical JSON courses without a language choice retain existing class metadata.
create or replace function private.sync_course_projection(p_state jsonb,p_actor uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c jsonb; l jsonb; e jsonb; sub jsonb; a record; cid uuid; lid uuid; sid uuid; csid uuid; tid text; previous_flag text;
begin
  previous_flag:=current_setting('aura.course_projection',true);
  perform set_config('aura.course_projection','on',true);
  for c in select value from jsonb_array_elements(p_state->'courses') loop
    cid:=private.course_platform_uuid(c->>'id');
    if c ? 'languageCode' and not exists(select 1 from private.certificate_languages where code=c->>'languageCode') then
      raise exception 'Choose a course language from the language list';
    end if;
    insert into public.classes(id,course_platform_id,name,language,level,color,starts_on,ends_on,regular_ends_on,status,timezone,is_active,learning_features)
    values(cid,c->>'id',c->>'name',coalesce((select name from private.certificate_languages where code=c->>'languageCode'),(select language from public.classes where id=cid),'English'),coalesce(c->>'level',''),coalesce(c->>'color','#6366f1'),(c->>'start')::date,(c->>'end')::date,(c->>'end')::date,(c->>'status')::public.cohort_status,c->>'timezone',c->>'status'='active',coalesce(c->'learningFeatures','{"classwork":true,"homework":true,"attendance":true,"exams":true}'::jsonb))
    on conflict(id) do update set name=excluded.name,language=excluded.language,level=excluded.level,color=excluded.color,starts_on=excluded.starts_on,ends_on=excluded.ends_on,regular_ends_on=excluded.regular_ends_on,status=excluded.status,timezone=excluded.timezone,is_active=excluded.is_active,learning_features=excluded.learning_features;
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
    where enrollment_item->>'courseId'=l->>'courseId' and l->>'date'>=enrollment_item->>'from' and (enrollment_item->>'until' is null or l->>'date'<enrollment_item->>'until')
      and not exists(select 1 from jsonb_array_elements(enrollment_item->'pauses') p where l->>'date'>=p->>'from' and (p->>'until' is null or l->>'date'<p->>'until'))
    on conflict(lesson_id,student_id) do nothing;
    for a in select key,value from jsonb_each(coalesce(l->'attendance','{}'::jsonb)) loop
      insert into public.attendance(lesson_id,student_id,status,marked_by) values(lid,a.key::uuid,(a.value->>'status')::public.attendance_status,p_actor)
      on conflict(lesson_id,student_id) do update set status=excluded.status,marked_by=excluded.marked_by,marked_at=now() where attendance.status is distinct from excluded.status;
    end loop;
  end loop;
  perform set_config('aura.course_projection',coalesce(previous_flag,''),true);
end $$;

-- Disabled classwork never enters monthly report checklists or reminder rosters.
do $$ declare definition text; begin
 select pg_get_functiondef('private.report_subjects(uuid,date)'::regprocedure) into definition;
 -- Both managed and legacy branches contain this predicate (legacy has another prefix).
 if strpos(definition,$old$c.status<>'draft'$old$)=0 then raise exception 'Report eligibility changed; review migration'; end if;
 execute replace(definition,$old$c.status<>'draft'$old$,$new$(c.learning_features->>'classwork')::boolean and c.status<>'draft'$new$);
end $$;

-- Check the feature before mutating a report; disabled cohorts create no empty report.
do $$ declare definition text; marker text := ' insert into public.monthly_reports'; begin
 select pg_get_functiondef('private.save_subject_evaluation(uuid,uuid,date,numeric,text,boolean)'::regprocedure) into definition;
 if strpos(definition,marker)=0 then raise exception 'Evaluation save changed; review migration'; end if;
 execute replace(definition,marker,$guard$
 if not (select (learning_features->>'classwork')::boolean from public.classes where id=cohort) then
  raise exception 'Classwork scores are disabled for this cohort';
 end if;
$guard$||marker);
end $$;

-- Direct assessment submissions must respect the cohort's creation choices.
-- This trigger runs before the existing waiver and notification triggers.
create function private.enforce_cohort_assessment_features() returns trigger
language plpgsql security invoker set search_path='' as $$
declare features jsonb;
begin
 select learning_features into features from public.classes where id=new.class_id;
 if not (features->>'exams')::boolean then
  if new.midterm_score is not null or new.final_score is not null or new.midterm_url<>'' or new.final_url<>'' then
   raise exception 'Exams are disabled for this cohort';
  end if;
  new.midterm_evaluation_required:=false;
  new.final_evaluation_required:=false;
  new.midterm_evaluation_waiver_confirmed:=false;
 end if;
 if not ((features->>'classwork')::boolean or (features->>'homework')::boolean or (features->>'attendance')::boolean)
  and (new.performance_score is not null or new.performance_url<>'') then
  raise exception 'Performance scores are disabled for this cohort';
 end if;
 return new;
end $$;
revoke all on function private.enforce_cohort_assessment_features() from public,anon,authenticated;
create trigger enforce_cohort_assessment_features before insert or update on public.course_assessments
 for each row execute function private.enforce_cohort_assessment_features();

-- Exams disabled at creation require no result-unlocking evaluation for issuance.
create or replace function private.require_evaluation_before_certificate() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if (select (learning_features->>'exams')::boolean from public.classes where id=new.class_id)
 and (not private.exam_evaluation_unlocked(new.class_id,new.student_id,'midterm')
 or not private.exam_evaluation_unlocked(new.class_id,new.student_id,'final')) then
  raise exception 'The student must complete required teacher evaluations before certificate issuance';
 end if;
 return new;
end $$;

-- Return the same choices to the certificate workspace, with its existing authorization.
do $$ declare definition text; marker text := $old$'language_code',$old$; begin
 select pg_get_functiondef('private.certificate_directory()'::regprocedure) into definition;
 if strpos(definition,marker)=0 then raise exception 'Certificate directory changed; review migration'; end if;
 execute replace(definition,marker,$new$'learning_features',c.learning_features,'language_code',$new$);
end $$;

-- Round the weighted cohort score to the nearest whole number, with half ties up.
create or replace function private.prepare_certificate() returns trigger language plpgsql security definer set search_path = '' as $$
declare
 template public.certificate_templates%rowtype;
 assessment public.course_assessments%rowtype;
 weights public.course_grading%rowtype;
 person public.profiles%rowtype;
 course public.classes%rowtype;
 key text;
 total numeric;
 performance_enabled boolean;
 exams_enabled boolean;
 weight_total numeric;
 enabled_count integer;
 code text;
begin
 if auth.uid() is null or private.certificate_role() not in ('teacher','admin') then raise exception 'Staff access required'; end if;
 if tg_op='UPDATE' then
  if private.certificate_role()<>'admin' then raise exception 'Only administrators can revoke certificates'; end if;
  if old.revoked_at is not null then raise exception 'This certificate is already revoked'; end if;
  if new.revoked_at is null or length(trim(coalesce(new.revocation_reason,''))) not between 1 and 1000 then raise exception 'A revocation reason is required'; end if;
  new.revoked_at:=now(); return new;
 end if;
 if not private.is_teacher_of_class(new.class_id) then raise exception 'You must teach this course to issue its certificates'; end if;
 if not exists(select 1 from public.class_enrollments where class_id=new.class_id and student_id=new.student_id) then raise exception 'Student is not enrolled in this course'; end if;
 select * into template from public.certificate_templates where id=new.template_id;
 if not found then raise exception 'Select a certificate template'; end if;
 select * into person from public.profiles where id=auth.uid();
 select * into course from public.classes where id=new.class_id;
 if course.status='draft' then raise exception 'Draft courses cannot receive certificates'; end if;
 select * into assessment from public.course_assessments where class_id=new.class_id and student_id=new.student_id for share;
 performance_enabled:=(course.learning_features->>'classwork')::boolean or (course.learning_features->>'homework')::boolean or (course.learning_features->>'attendance')::boolean;
 exams_enabled:=(course.learning_features->>'exams')::boolean;
 if not found and (exams_enabled or performance_enabled) then raise exception '%',case when exams_enabled and performance_enabled then 'Complete all three assessments before issuing a certificate' else 'Complete all enabled assessments before issuing a certificate' end; end if;
 if (exams_enabled and (assessment.midterm_score is null or assessment.final_score is null))
 or (performance_enabled and assessment.performance_score is null) then
 raise exception '%',case when exams_enabled and performance_enabled then 'Complete all three assessment scores before issuing a certificate' else 'Complete all enabled assessment scores before issuing a certificate' end; end if;
 select * into weights from public.course_grading where class_id=new.class_id for share;
 if not found then weights.midterm_weight:=20; weights.final_weight:=40; weights.performance_weight:=40; end if;
 -- Certificate performance is still separately reviewed, when any performance score is enabled.
 if not exams_enabled then weights.midterm_weight:=0; weights.final_weight:=0; assessment.midterm_score:=null; assessment.final_score:=null; end if;
 if not performance_enabled then weights.performance_weight:=0; assessment.performance_score:=null; end if;
 weight_total:=weights.midterm_weight+weights.final_weight+weights.performance_weight;
 enabled_count:=(case when exams_enabled then 2 else 0 end)+(case when performance_enabled then 1 else 0 end);
 if enabled_count>0 and weight_total=0 then
  weights.midterm_weight:=case when exams_enabled then 1 else 0 end;
  weights.final_weight:=case when exams_enabled then 1 else 0 end;
  weights.performance_weight:=case when performance_enabled then 1 else 0 end;
  weight_total:=enabled_count;
 end if;
 if enabled_count>0 and enabled_count<3 then
  weights.midterm_weight:=round(weights.midterm_weight*100/weight_total,2);
  weights.final_weight:=case when exams_enabled then 100-weights.midterm_weight else 0 end;
  weights.performance_weight:=case when performance_enabled then 100 else 0 end;
 end if;
 if new.language_code is null or not exists(select 1 from private.certificate_languages l where l.code=new.language_code) then raise exception 'Choose a language from the ISO 639-1 list'; end if;
 if jsonb_typeof(new.details) is distinct from 'object' or octet_length(new.details::text)>20000 then raise exception 'Certificate information is required'; end if;
 foreach key in array array['course_name','student_name','awarding_organization','qualification','starts_on','ends_on','hours','issue_date','issuer_position','issuer_email'] || template.required_fields loop
  if length(trim(coalesce(new.details->>key,''))) not between 1 and 2000 then raise exception 'Missing or invalid certificate field: %',key; end if;
 end loop;
 if (new.details->>'ends_on')::date < (new.details->>'starts_on')::date or (new.details->>'ends_on')::date>current_date then raise exception 'The course must be completed before issuing a certificate'; end if;
 if (new.details->>'issue_date')::date < (new.details->>'ends_on')::date or (new.details->>'issue_date')::date > current_date then raise exception 'Issue date must follow course completion and cannot be in the future'; end if;
 if (new.details->>'hours')::numeric <= 0 or (new.details->>'hours')::numeric > 100000 then raise exception 'Study hours must be positive and at most 100000'; end if;
 if new.details->>'issuer_email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Valid issuer contact email required'; end if;
 total:=case when enabled_count>0 then round((coalesce(assessment.midterm_score,0)*weights.midterm_weight+coalesce(assessment.final_score,0)*weights.final_weight+coalesce(assessment.performance_score,0)*weights.performance_weight)/100) else null end;
 loop
  code:=chr(65+floor(random()*26)::integer)||chr(65+floor(random()*26)::integer)||'-'||new.language_code||'-'||lpad(floor(random()*100000)::integer::text,5,'0');
  -- Serialize each candidate to protect the uniqueness check against concurrent issues.
  perform pg_advisory_xact_lock(hashtextextended(code,0));
  exit when not exists(select 1 from public.certificates where credential_code=code);
 end loop;
 new.credential_code:=code; new.verification_token:=gen_random_uuid(); new.issued_at:=now();
 new.issued_by:=auth.uid(); new.revoked_at:=null; new.revocation_reason:=null; new.file_url:=null;
 new.title:=template.title; new.document_language:='English';
 new.issuer:=jsonb_build_object('name',person.full_name,'email',new.details->>'issuer_email','phone',coalesce(new.details->>'issuer_phone',''),'position',new.details->>'issuer_position');
 new.details:=(new.details - 'learning_features' - 'institution' - 'institution_address' - 'issue_place') || jsonb_build_object('course_name',new.details->>'course_name','template_name',template.name,'statement',template.statement,
 'final_score',total,'midterm_score',assessment.midterm_score,'exam_score',assessment.final_score,'performance_score',assessment.performance_score,
 'midterm_weight',weights.midterm_weight,'final_weight',weights.final_weight,'performance_weight',weights.performance_weight);
 return new;
end $$;

-- Public paper requests use the issued snapshot, never mutable course metadata.
-- Historical certificates without score fields retain their prior request behavior.
do $$ declare definition text; marker text := ' perform pg_advisory_xact_lock'; begin
 select pg_get_functiondef('private.request_examination_papers(text,text,text,text,text,text[])'::regprocedure) into definition;
 if strpos(definition,marker)=0 then raise exception 'Paper request changed; review migration'; end if;
 execute replace(definition,marker,$guard$
 if exists(select 1 from unnest(papers) component cross join public.certificates c
  where c.id=target and c.details ? (case component when 'final' then 'exam_score' else component||'_score' end)
  and c.details->>(case component when 'final' then 'exam_score' else component||'_score' end) is null) then
  raise exception 'These assessment records are disabled for this certificate';
 end if;
$guard$||marker);
end $$;

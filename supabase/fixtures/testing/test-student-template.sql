-- Run only against the account explicitly designated for testing. No other student is enrolled.
-- This is a one-time seed, not a migration or production startup hook.
begin;
-- Read-only fingerprints of every other student's records. New evaluation metadata is excluded.
do $$
declare entry record; clause text; snapshot jsonb:='{}'; summary jsonb; target uuid;
begin
 select id into strict target from public.profiles where lower(email)='test.student@aura.academy' and role='student';
 for entry in
  select t.table_schema,t.table_name,string_agg(c.column_name,',' order by c.column_name) as identity_columns
  from information_schema.tables t join information_schema.columns c using(table_schema,table_name)
  where t.table_type='BASE TABLE' and t.table_schema in ('public','private') and c.column_name in ('student_id','recipient_id')
  group by t.table_schema,t.table_name
 loop
  clause:=case when entry.identity_columns like '%student_id%' then 'student_id' else 'recipient_id' end;
  execute format('select jsonb_build_object(''rows'',count(*),''digest'',md5(coalesce(string_agg(record::text,E''\n'' order by record::text),''''))) from (select to_jsonb(t)-''midterm_evaluation_required''-''final_evaluation_required''-''midterm_evaluation_waiver_confirmed'' record from %I.%I t where %I is not null and %I<>$1) q',entry.table_schema,entry.table_name,clause,clause)
   into summary using target;
  snapshot:=snapshot||jsonb_build_object(entry.table_schema||'.'||entry.table_name,summary);
 end loop;
 select jsonb_build_object('rows',count(*),'digest',md5(coalesce(string_agg(to_jsonb(p)::text,E'\n' order by p.id),''))) into summary from public.profiles p where p.role='student' and p.id<>target;
 snapshot:=snapshot||jsonb_build_object('public.profiles',summary);
 perform set_config('aura.test_student_integrity',snapshot::text,true);
end $$;
select current_setting('aura.test_student_integrity')::jsonb as integrity;

do $$
declare
 student uuid; teacher uuid; actor uuid; fixture jsonb; k text; row_data jsonb; revision bigint; course uuid; credential uuid; chosen_template uuid; lesson record; total integer:=0;
begin
 select id into strict student from public.profiles where lower(email)='test.student@aura.academy' and role='student' and status='active';
 select id into strict teacher from public.profiles where lower(email)='yaroslav.dolzhenkov@icloud.com' and role='teacher' and status='active';
 select id into strict actor from public.profiles where lower(email)='admin@aura.university' and role='admin' and status='active';
 if exists(select 1 from private.course_platform_records where id like 'test-student-evaluations-%') then raise exception 'Test environment already exists; do not reset completed tests implicitly'; end if;
 fixture:=replace(replace(replace('__FIXTURE_STATE_JSON__','__TEST_STUDENT__',student::text),'__TEST_TEACHER__',teacher::text),'__TEST_ADMIN__',actor::text)::jsonb;
 if exists(select 1 from jsonb_array_elements(fixture->'enrollments') e where e->>'studentId'<>student::text) then raise exception 'Fixture must contain only the designated test student'; end if;
 perform private.assert_cohort_timezones(fixture);
 select r.revision into revision from private.course_platform_revision r for update;
 -- Insert new engine records only. Do not re-project or update existing cohorts/enrollments.
 foreach k in array array['courses','plans','sessions','enrollments','terms','obligations','events','rates','earnings','resources','audit','outbox'] loop
  for row_data in select value from jsonb_array_elements(fixture->k) loop
   if k='outbox' then row_data:=jsonb_set(row_data,'{revision}',to_jsonb(revision+1)); end if;
   insert into private.course_platform_records(kind,id,course_id,student_id,teacher_id,data)
    values(k,row_data->>'id',coalesce(row_data->>'courseId',case when k='courses' then row_data->>'id' end),nullif(row_data->>'studentId','')::uuid,nullif(row_data->>'teacherId','')::uuid,row_data);
  end loop;
 end loop;
 update private.course_platform_revision r set revision=r.revision+1 where singleton;
 perform private.sync_course_projection(fixture,actor);
 perform set_config('request.jwt.claim.sub',actor::text,true);
 select id into strict chosen_template from public.certificate_templates where name='Course completion' order by id limit 1;
 for row_data in select value from jsonb_array_elements(fixture->'courses') loop
  course:=private.course_platform_uuid(row_data->>'id');
  insert into public.course_grading(class_id) values(course);
  case row_data->>'id'
   when 'test-student-evaluations-midterm' then
    insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score,feedback) values(course,student,0,87,85,'TEST feedback · visible after the midterm evaluation.');
   when 'test-student-evaluations-final' then
    insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score,midterm_evaluation_required,midterm_evaluation_waiver_confirmed,final_evaluation_required) values(course,student,78,88,90,false,true,true);
   when 'test-student-evaluations-empty' then
    insert into public.course_assessments(class_id,student_id) values(course,student);
   when 'test-student-evaluations-waiver' then
    insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score,midterm_evaluation_required,midterm_evaluation_waiver_confirmed,feedback) values(course,student,75,90,95,false,true,'TEST · Administrator approval confirmed for the midterm waiver.');
   when 'test-student-evaluations-existing' then
    insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score,midterm_evaluation_required,midterm_evaluation_waiver_confirmed,feedback) values(course,student,81,92,96,false,true,'TEST · Previously uploaded records remain unlocked.');
   when 'test-student-evaluations-completed' then
    insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score,final_evaluation_required) values(course,student,80,90,100,true);
    perform set_config('request.jwt.claim.sub',student::text,true);
    perform public.submit_teacher_evaluation(course,'midterm',18,17,36,19,'TEST anonymous response · Practical lessons.','TEST anonymous response · More speaking practice.');
    perform public.submit_teacher_evaluation(course,'final',20,20,40,20,'TEST anonymous response · Clear explanations.','');
    perform set_config('request.jwt.claim.sub',actor::text,true);
   when 'test-student-evaluations-revoked' then
    insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score,midterm_evaluation_required,midterm_evaluation_waiver_confirmed) values(course,student,76,84,90,false,true);
   else raise exception 'Unknown test scenario';
  end case;
  -- Public sample PDF; no real learner's documents are used.
  update public.course_assessments a set
   midterm_url=case when midterm_score is not null then 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' else '' end,
   final_url=case when final_score is not null then 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' else '' end,
   performance_url=case when performance_score is not null then 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' else '' end
  where a.student_id=student and a.class_id=course;
  if row_data->>'id' in ('test-student-evaluations-completed','test-student-evaluations-revoked') then
   insert into public.certificates(student_id,class_id,title,credential_code,template_id,language_code,details)
    values(student,course,'','',chosen_template,'ZHO',jsonb_build_object('course_name',row_data->>'name','student_name','TEST STUDENT · SAMPLE ONLY','awarding_organization','Aura Academy · TEST CERTIFICATE','qualification','TEST Chinese A1','starts_on','2026-09-01','ends_on','2026-09-30','hours','4','issue_date',(now() at time zone 'Asia/Dubai')::date::text,'issuer_position','Administrator · TEST ONLY','issuer_email','test.student@aura.academy')) returning id into credential;
   if row_data->>'id'='test-student-evaluations-revoked' then update public.certificates set revoked_at=now(),revocation_reason='TEST ONLY · Practice certificate revocation.' where id=credential and student_id=student; end if;
  end if;
 end loop;
 course:=private.course_platform_uuid('test-student-evaluations-midterm');
 for lesson in select id from public.lessons where class_id=course and starts_at<'2026-10-01' order by starts_at limit 4 loop
  update public.lesson_homework set status=case total when 0 then 'completed'::public.homework_completion_status when 1 then 'incomplete'::public.homework_completion_status when 2 then 'poor'::public.homework_completion_status else 'completed'::public.homework_completion_status end,note='TEST homework history',updated_by=actor,updated_at=now() where lesson_id=lesson.id and student_id=student;
  total:=total+1;
 end loop;
 perform public.save_subject_evaluation(private.course_platform_uuid('test-student-evaluations-midterm/chinese'),student,'2026-09-01',85,'TEST monthly evaluation · September',true);
 if exists(select 1 from public.class_enrollments e join public.classes c on c.id=e.class_id where c.course_platform_id like 'test-student-evaluations-%' and e.student_id<>student) then raise exception 'Another student was enrolled; rolling back'; end if;
end $$;
-- Read-only fingerprints of every other student's records. New evaluation metadata is excluded.
do $$
declare entry record; clause text; snapshot jsonb:='{}'; summary jsonb; target uuid;
begin
 select id into strict target from public.profiles where lower(email)='test.student@aura.academy' and role='student';
 for entry in
  select t.table_schema,t.table_name,string_agg(c.column_name,',' order by c.column_name) as identity_columns
  from information_schema.tables t join information_schema.columns c using(table_schema,table_name)
  where t.table_type='BASE TABLE' and t.table_schema in ('public','private') and c.column_name in ('student_id','recipient_id')
  group by t.table_schema,t.table_name
 loop
  clause:=case when entry.identity_columns like '%student_id%' then 'student_id' else 'recipient_id' end;
  execute format('select jsonb_build_object(''rows'',count(*),''digest'',md5(coalesce(string_agg(record::text,E''\n'' order by record::text),''''))) from (select to_jsonb(t)-''midterm_evaluation_required''-''final_evaluation_required''-''midterm_evaluation_waiver_confirmed'' record from %I.%I t where %I is not null and %I<>$1) q',entry.table_schema,entry.table_name,clause,clause)
   into summary using target;
  snapshot:=snapshot||jsonb_build_object(entry.table_schema||'.'||entry.table_name,summary);
 end loop;
 select jsonb_build_object('rows',count(*),'digest',md5(coalesce(string_agg(to_jsonb(p)::text,E'\n' order by p.id),''))) into summary from public.profiles p where p.role='student' and p.id<>target;
 snapshot:=snapshot||jsonb_build_object('public.profiles',summary);
 perform set_config('aura.test_student_integrity_after',snapshot::text,true);
end $$;
select current_setting('aura.test_student_integrity_after')::jsonb as integrity;

do $$begin
 if current_setting('aura.test_student_integrity')::jsonb is distinct from current_setting('aura.test_student_integrity_after')::jsonb then
  raise exception 'Another student data changed during setup; rolling back all test fixtures';
 end if;
end $$;
commit;
select c.name,c.id as class_id,a.midterm_evaluation_required,a.final_evaluation_required from public.classes c join public.course_assessments a on a.class_id=c.id where c.course_platform_id like 'test-student-evaluations-%' and a.student_id=(select id from public.profiles where lower(email)='test.student@aura.academy') order by c.name;

begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('ac100000-0000-4000-8000-000000000001','features-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Features Admin"}'),
('ac100000-0000-4000-8000-000000000002','features-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Features Teacher"}'),
('ac100000-0000-4000-8000-000000000003','features-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Features Student"}');
select set_config('request.jwt.claim.sub','ac100000-0000-4000-8000-000000000001',true);
insert into public.classes(id,name,status,level) values('ac200000-0000-4000-8000-000000000001','Historical default','active','B1');
select is((select learning_features from public.classes where id='ac200000-0000-4000-8000-000000000001'),'{"classwork":true,"homework":true,"attendance":true,"exams":true}'::jsonb,'Old creation payloads retain all features');
select throws_ok($$insert into public.classes(name,level,learning_features) values('Bad config','B1','{"classwork":false}')$$,'23514','new row for relation "classes" violates check constraint "classes_learning_features_check"','Incomplete feature payload is rejected');
select throws_ok($$update public.classes set learning_features='{"classwork":false,"homework":false,"attendance":false,"exams":false}'$$,'P0001','Cohort scoring options are fixed at creation','Direct updates cannot alter cohort choices');

-- Verify real eligibility, disabled writes, and issuance for every feature combination.
do $$
declare mask integer; cid uuid; sid uuid; subject uuid; features jsonb; exams boolean; performance boolean;
 period date:=(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date;
 cert public.certificates; details jsonb:='{"course_name":"Feature course","student_name":"Feature Student","awarding_organization":"Aura Academy","qualification":"B1","starts_on":"2025-01-01","ends_on":"2025-02-01","hours":"10","issue_date":"2025-02-01","issuer_position":"Teacher","issuer_email":"teacher@example.invalid"}';
begin
 for mask in 0..15 loop
  exams:=(mask & 8)<>0; performance:=(mask & 7)<>0;
  features:=jsonb_build_object('classwork',(mask & 1)<>0,'homework',(mask & 2)<>0,'attendance',(mask & 4)<>0,'exams',exams);
  insert into public.classes(name,status,level,learning_features) values('Feature course '||mask,'active','B1',features) returning id into cid;
  insert into public.subjects(name) values('Feature subject '||mask) returning id into subject;
  insert into public.class_subjects(class_id,subject_id) values(cid,subject) returning id into sid;
  insert into public.class_teachers(class_id,teacher_id) values(cid,'ac100000-0000-4000-8000-000000000002');
  insert into public.teaching_assignments(class_subject_id,teacher_id) values(sid,'ac100000-0000-4000-8000-000000000002');
  insert into public.class_enrollments(class_id,student_id,enrolled_at) values(cid,'ac100000-0000-4000-8000-000000000003',period-interval '1 month');
  insert into public.lessons(class_id,class_subject_id,title,starts_at,status) values(cid,sid,'Feature lesson',period+interval '1 day','completed');
  perform public.is(jsonb_array_length(private.cohort_report_subjects('ac100000-0000-4000-8000-000000000003',period,cid)),case when (mask & 1)<>0 then 1 else 0 end,'Report eligibility respects classwork choice '||mask);
  if (mask & 1)=0 then
   begin
    perform public.save_subject_evaluation(sid,'ac100000-0000-4000-8000-000000000003',period,90,'',true);
    raise exception 'Disabled classwork write unexpectedly succeeded';
   exception when others then
    if sqlerrm<>'Classwork scores are disabled for this cohort' then raise; end if;
   end;
   perform public.ok(not exists(select 1 from public.monthly_reports where class_id=cid),'Disabled classwork creates no report '||mask);
  else
   perform public.save_subject_evaluation(sid,'ac100000-0000-4000-8000-000000000003',period,90,'',true);
   perform public.ok(exists(select 1 from public.monthly_report_versions v join public.monthly_reports r on r.id=v.report_id where r.class_id=cid),'Enabled classwork publishes '||mask);
  end if;
  if not exams then
   begin
    insert into public.course_assessments(class_id,student_id,midterm_score) values(cid,'ac100000-0000-4000-8000-000000000003',50);
    raise exception 'Disabled exam write unexpectedly succeeded';
   exception when others then if sqlerrm<>'Exams are disabled for this cohort' then raise; end if; end;
  end if;
  if not performance then
   begin
    insert into public.course_assessments(class_id,student_id,performance_score) values(cid,'ac100000-0000-4000-8000-000000000003',50);
    raise exception 'Disabled performance write unexpectedly succeeded';
   exception when others then if sqlerrm<>'Performance scores are disabled for this cohort' then raise; end if; end;
  end if;
  -- With every category disabled, issuance needs no assessment row at all.
  if exams or performance then
   insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score,midterm_evaluation_required,final_evaluation_required)
    values(cid,'ac100000-0000-4000-8000-000000000003',case when exams then 80 end,case when exams then 90 end,case when performance then 100 end,false,false);
  end if;
  insert into public.certificates(student_id,class_id,title,credential_code,template_id,language_code,details)
   values('ac100000-0000-4000-8000-000000000003',cid,'','','00000000-0000-4000-8000-000000000001','ENG',details) returning * into cert;
  perform public.is((cert.details->>'final_score')::numeric,case when exams and performance then 92 when exams then 87 when performance then 100 else null end::numeric,'Certificate grade respects enabled components '||mask);
  perform public.is((cert.details->>'midterm_score')::numeric,case when exams then 80 else null end::numeric,'Certificate omits disabled exams '||mask);
  perform public.is((cert.details->>'performance_score')::numeric,case when performance then 100 else null end::numeric,'Certificate omits disabled performance '||mask);
 end loop;
end $$;
select ok(true,'All 16 eligibility, write enforcement, and certificate combinations passed');
select is(jsonb_array_length(private.certificate_directory()->'courses'),17,'Authorized certificate directory retains disabled cohorts');
select ok((private.certificate_directory()->'courses'->0) ? 'learning_features','Certificate directory exposes cohort choices');
select ok(not has_function_privilege('authenticated','private.enforce_cohort_assessment_features()','execute'),'Assessment guard is not a client endpoint');
set local role authenticated;
select set_config('request.jwt.claim.sub','ac100000-0000-4000-8000-000000000002',true);
select throws_ok($$insert into public.course_assessments(class_id,student_id,midterm_score) select id,'ac100000-0000-4000-8000-000000000003',50 from public.classes where name='Feature course 0'$$,'P0001','Exams are disabled for this cohort','Authenticated teacher cannot submit disabled exam scores');
select throws_ok($$insert into public.course_assessments(class_id,student_id,performance_score) select id,'ac100000-0000-4000-8000-000000000003',50 from public.classes where name='Feature course 0'$$,'P0001','Performance scores are disabled for this cohort','Authenticated teacher cannot submit disabled performance scores');
select throws_ok($$select public.request_examination_papers((select credential_code from public.certificates c join public.classes cl on cl.id=c.class_id where cl.name='Feature course 1'),'Employer','Example company','hr@example.invalid','Check student completion',array['midterm'])$$,'P0001','These assessment records are disabled for this certificate','Public record request cannot request disabled exams');
select set_config('request.jwt.claim.sub','ac100000-0000-4000-8000-000000000003',true);
select is((select count(*) from jsonb_array_elements(public.student_course_assessments()) a where (a->>'midterm_available')::boolean),8::bigint,'Student sees exam availability only in exam-enabled cohorts');
reset role;
select finish();
rollback;

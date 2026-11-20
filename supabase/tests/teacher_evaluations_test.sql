begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('e1000000-0000-4000-8000-000000000001','eval-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Evaluation Admin"}'),
('e1000000-0000-4000-8000-000000000002','eval-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Evaluation Student"}'),
('e1000000-0000-4000-8000-000000000003','eval-other@example.invalid',now(),'{"role":"student"}','{"full_name":"Other Evaluation Student"}'),
('e1000000-0000-4000-8000-000000000004','eval-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Evaluation Teacher"}'),
('e1000000-0000-4000-8000-000000000005','eval-other-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Other Evaluation Teacher"}');
insert into public.classes(id,name,level,status) values
('e2000000-0000-4000-8000-000000000001','Evaluation course','B2','active');
insert into public.class_enrollments(class_id,student_id) values
('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000002'),
('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003');
insert into public.class_teachers(class_id,teacher_id) values
('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000004');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
insert into public.course_assessments(class_id,student_id) values
('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000002');
select is((select midterm_evaluation_required from public.course_assessments),true,'New midterms require evaluation by default');
select is((select final_evaluation_required from public.course_assessments),false,'Final evaluation defaults to off');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is(public.student_course_assessments()->0->>'midterm_available','false','No midterm upload means no records yet');
select is(public.student_course_assessments()->0->>'final_available','false','No final upload means no records yet');
select is(public.student_course_assessments(500),'[]'::jsonb,'Student assessment pagination returns no duplicate rows');
select throws_ok($$select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','midterm',10,10,20,10)$$,'P0001','This exam is not available for evaluation','Cannot evaluate before exam records exist');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set midterm_score=0,midterm_url='https://example.invalid/locked-midterm',final_score=88,final_url='https://example.invalid/open-final',performance_score=75,feedback='Protected shared feedback';
select throws_ok($$update public.course_assessments set midterm_evaluation_required=false$$,'P0001','Confirm administrator approval before disabling the midterm evaluation requirement','Teacher cannot waive without confirming approval');
insert into public.certificates(student_id,class_id,title,credential_code,template_id,language_code,details) values('e1000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001','','','00000000-0000-4000-8000-000000000001','ENG','{"course_name":"Evaluation course","student_name":"Evaluation Student","awarding_organization":"Aura Academy","qualification":"B2","starts_on":"2026-01-01","ends_on":"2026-06-01","hours":"120","issue_date":"2026-09-29","issuer_position":"Teacher","issuer_email":"teacher@example.invalid"}');
select is((select count(*) from public.certificates),1::bigint,'Assigned teacher can issue a certificate with a pending midterm evaluation');
select is((select details->>'midterm_score' from public.certificates),'0.00','Certificate snapshots the saved zero score before evaluation');
select is(public.staff_course_assessments()->0->>'midterm_evaluation_completed','false','Issuance does not complete the midterm evaluation');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.course_assessments),0::bigint,'Raw REST reads cannot reveal locked records');
select is(public.student_course_assessments()->0->>'midterm_available','true','A zero score counts as an uploaded record');
select is(public.student_course_assessments()->0->>'midterm_score',null::text,'Midterm score is masked');
select is(public.student_course_assessments()->0->>'midterm_url','','Midterm URL is masked');
select is(public.student_course_assessments()->0->>'feedback','','Shared feedback is masked');
select is(public.student_course_assessments()->0->>'final_score','88.00','Unrestricted final score remains visible');
select is(public.student_course_assessments()->0->>'final_url','https://example.invalid/open-final','Unrestricted final record remains visible');
select is(public.student_course_assessments()->0->>'performance_score','75.00','Performance remains visible');
select throws_ok($$select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','midterm',21,10,20,10)$$,'23514','new row for relation "teacher_evaluations" violates check constraint "teacher_evaluations_attitude_check"','Scores outside 0–20 rejected');
select throws_ok($$select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','midterm',10,10,41,10)$$,'23514','new row for relation "teacher_evaluations" violates check constraint "teacher_evaluations_methodology_check"','Scores outside 0–40 rejected');
select throws_ok($$select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','midterm',1.5,10,20,10)$$,'23514','new row for relation "teacher_evaluations" violates check constraint "teacher_evaluations_attitude_check"','Fractional scores rejected without rounding');
select throws_ok($$select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','final',10,10,20,10)$$,'P0001','This exam is not available for evaluation','No evaluation can be submitted for an exam with requirement off');
select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','midterm',0,20,40,20);
select is(public.student_course_assessments()->0->>'midterm_score','0.00','Submission unlocks zero midterm score');
select is(public.student_course_assessments()->0->>'midterm_url','https://example.invalid/locked-midterm','Submission unlocks midterm records');
select is(public.student_course_assessments()->0->>'midterm_evaluation_completed','true','Completion survives reload');
select is((select count(*) from public.teacher_evaluations),0::bigint,'Students cannot read even their own anonymous answers');
select throws_ok($$select * from private.teacher_evaluation_receipts$$,'42501','permission denied for table teacher_evaluation_receipts','Private completion receipts cannot be queried');
select throws_ok($$select public.staff_course_assessments()$$,'P0001','Staff access required','Student cannot inspect staff completion records');
select throws_ok($$update public.teacher_evaluations set attitude=20$$,'42501','permission denied for table teacher_evaluations','Submitted evaluations cannot be rewritten');
select throws_ok($$delete from public.teacher_evaluations$$,'42501','permission denied for table teacher_evaluations','Submitted evaluations cannot be deleted');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
update public.course_assessments set final_evaluation_required=true;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
insert into public.certificates(student_id,class_id,title,credential_code,template_id,language_code,details) values('e1000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001','','','00000000-0000-4000-8000-000000000001','ENG','{"course_name":"Evaluation course","student_name":"Evaluation Student","awarding_organization":"Aura Academy","qualification":"B2","starts_on":"2026-01-01","ends_on":"2026-06-01","hours":"120","issue_date":"2026-09-29","issuer_position":"Teacher","issuer_email":"teacher@example.invalid"}');
select is((select count(*) from public.certificates),2::bigint,'Administrator can issue a certificate with a pending final evaluation');
select is(public.staff_course_assessments()->0->>'final_evaluation_completed','false','Issuance does not complete the final evaluation');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
select is((select count(*) from public.teacher_evaluations),0::bigint,'Assigned teacher cannot read evaluation answers');
select throws_ok($$select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','final',20,20,40,20)$$,'P0001','Active student account required','Teachers cannot submit answers for students');
select is(public.staff_course_assessments()->0->>'midterm_evaluation_completed','true','Teachers get completion status separately from answers');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000005',true);
select is((select count(*) from public.teacher_evaluations),0::bigint,'Unassigned teacher cannot read responses');
select throws_ok($$select public.student_course_assessments()$$,'P0001','Active student account required','Staff cannot use student-only RPC');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000003',true);
select is(public.student_course_assessments(),'[]'::jsonb,'Another student cannot fetch exam records');
select is((select count(*) from public.teacher_evaluations),0::bigint,'Another student cannot read responses');
select throws_ok($$select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','final',10,10,20,10)$$,'P0001','This exam is not available for evaluation','Another student cannot unlock records for their peer');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select is(public.student_course_assessments()->0->>'midterm_score','0.00','Midterm completion does not depend on final');
select is(public.student_course_assessments()->0->>'final_score',null::text,'Opted-in final score is locked separately');
select is(public.student_course_assessments()->0->>'final_url','','Opted-in final link is masked');
select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','final',20,20,40,20,'Practical lessons','More speaking practice');
select is(public.student_course_assessments()->0->>'final_score','88.00','Final submission unlocks final score');
select is(public.student_course_assessments()->0->>'feedback','Protected shared feedback','Shared feedback unlocks after both requirements are met');
select is((select count(*) from public.course_assessments),1::bigint,'Raw own assessment is readable after both submissions');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000004',true);
insert into public.course_assessments(class_id,student_id,midterm_score,midterm_evaluation_required,midterm_evaluation_waiver_confirmed)
values('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003',55,false,true);
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000003',true);
select is(public.student_course_assessments()->0->>'midterm_score','55.00','Confirmed administrator approval allows teacher waiver');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
select is((select count(*) from public.teacher_evaluations),2::bigint,'Administrator can review all submitted responses');
select is((select liked from public.teacher_evaluations where component='midterm'),'','Open ended questions are optional');
select ok((select bool_and(evaluation_id ~ '^[0-9]{2}-[A-Z0-9]{5}$') from public.teacher_evaluations),'Evaluation IDs use ordered prefix and random course code');
select is((select left(evaluation_id,2) from public.teacher_evaluations where component='midterm'),'01','First accepted submission has prefix 01');
select is((select left(evaluation_id,2) from public.teacher_evaluations where component='final'),'02','Second submission has prefix 02');
select is((select count(distinct right(evaluation_id,5)) from public.teacher_evaluations),1::bigint,'Course keeps the same random code across exams');
select ok((select bool_and(submitted_on=(now() at time zone 'Asia/Dubai')::date) from public.teacher_evaluations),'Submissions record a calendar date');
select ok(not exists(select 1 from information_schema.columns where table_schema='public' and table_name='teacher_evaluations' and column_name in ('student_id','submitted_at','receipt_id')),'Responses contain no identity or precise timestamp');
select is(public.staff_course_assessments()->0->>'midterm_evaluation_completed','true','Staff can check completion without reading answers');
select throws_ok($$insert into public.teacher_evaluations(class_id,component,attitude,content,methodology,results) values('e2000000-0000-4000-8000-000000000001','midterm',20,20,40,20)$$,'42501','permission denied for table teacher_evaluations','Even administrators cannot fabricate responses');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','midterm',10,10,10,10);
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
select is((select count(*) from public.teacher_evaluations),2::bigint,'A retried request never creates another response or consumes a number');
select is((select attitude from public.teacher_evaluations where component='midterm'),0::numeric,'Retried submission leaves original answers unchanged');
reset role;
insert into public.classes(id,name,level,status) values('e2000000-0000-4000-8000-000000000002','Second evaluation course','A1','active');
insert into public.class_enrollments(class_id,student_id) values('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002');
insert into public.course_assessments(class_id,student_id,midterm_score) values('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002',80);
set local role authenticated;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000002','midterm',20,20,40,20);
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
select is((select left(evaluation_id,2) from public.teacher_evaluations where class_id='e2000000-0000-4000-8000-000000000002'),'01','Numbering restarts for each course');
select is((select count(distinct right(evaluation_id,5)) from public.teacher_evaluations),2::bigint,'Distinct courses have distinct random codes');
reset role;
-- A larger cohort must not truncate IDs after submission 99.
update private.teacher_evaluation_courses set submission_count=99 where class_id='e2000000-0000-4000-8000-000000000001';
insert into public.teacher_evaluations(class_id,component,attitude,content,methodology,results) values('e2000000-0000-4000-8000-000000000001','midterm',20,20,40,20);
select ok((select evaluation_id like '100-%' from public.teacher_evaluations where submission_number=100),'IDs expand safely beyond 99 responses');
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role authenticated;
select throws_ok($$select public.student_course_assessments()$$,'P0001','Active student account required','RPC denies a missing identity');
set local role anon;
select throws_ok($$select public.student_course_assessments()$$,'42501','permission denied for function student_course_assessments','Anonymous users cannot call the RPC');
select throws_ok($$select * from public.teacher_evaluations$$,'42501','permission denied for table teacher_evaluations','Anonymous users cannot access responses');
select throws_ok($$select public.submit_teacher_evaluation('e2000000-0000-4000-8000-000000000001','midterm',20,20,40,20)$$,'42501','permission denied for function submit_teacher_evaluation','Unauthenticated visitors cannot submit evaluations');
select * from finish();
rollback;

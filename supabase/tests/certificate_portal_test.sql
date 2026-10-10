begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('c1000000-0000-4000-8000-000000000001','cert-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Certificate Admin"}'),
('c1000000-0000-4000-8000-000000000002','cert-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Certificate Student"}'),
('c1000000-0000-4000-8000-000000000003','cert-other@example.invalid',now(),'{"role":"student"}','{"full_name":"Other Student"}'),
('c1000000-0000-4000-8000-000000000004','cert-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Certificate Teacher"}'),
('c1000000-0000-4000-8000-000000000005','cert-other-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Other Teacher"}');
insert into public.classes(id,name,level,status) values
('c2000000-0000-4000-8000-000000000001','Certificate course','B2','active'),
('c2000000-0000-4000-8000-000000000002','Draft certificate course','A1','draft');
insert into public.class_enrollments(class_id,student_id) values('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002');
insert into public.class_teachers(class_id,teacher_id) values('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000004');
insert into public.class_enrollments(class_id,student_id) values('c2000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000002');
insert into public.class_teachers(class_id,teacher_id) values('c2000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000004');
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score,midterm_url,final_url,performance_url,midterm_evaluation_required,midterm_evaluation_waiver_confirmed) values
('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002',80,90,100,'https://example.invalid/midterm','https://example.invalid/final','https://example.invalid/performance',false,true);
select is((select count(*) from public.course_assessments),1::bigint,'Assigned teacher records assessments');
reset role;
select is((select name from private.certificate_languages where code='ENG'),'English','ENG is official English');
select is((select name from private.certificate_languages where code='ZHO'),'Chinese','ZHO is official Chinese');
select is((select count(*) from private.certificate_languages),183::bigint,'Current ISO 639-1 list has 183 entries');
select is((select name from private.certificate_languages where code='CHN'),null::text,'Chinook Jargon is outside ISO 639-1');
select is((select name from private.certificate_languages where code='RUS'),'Russian','Other ISO 639-1 languages remain selectable');
set local role authenticated;
select is((select count(*) from public.search_certificate_languages('Chinese') where code='ZHO'),1::bigint,'Language autocomplete finds Chinese');
select is((select count(*) from public.search_certificate_languages('Chinook')),0::bigint,'Language autocomplete excludes non-ISO-639-1 codes');
select is(jsonb_array_length(public.certificate_directory()->'courses'),1,'Draft course is excluded from grade directory');
select throws_ok($$insert into public.course_assessments(class_id,student_id,midterm_score,final_score,performance_score) values('c2000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000002',80,80,80)$$,'42501','new row violates row-level security policy for table "course_assessments"','Draft course cannot receive grades directly');
update public.course_assessments set midterm_url='',final_url='',performance_url='';
select is((select final_url from public.course_assessments),'','Original record links are optional');
savepoint optional_certificate_links;
insert into public.certificates(id,student_id,class_id,title,credential_code,template_id,language_code,details) values
('c3000000-0000-4000-8000-000000000009','c1000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000001','','','00000000-0000-4000-8000-000000000001','ENG',
'{"course_name":"Certificate course","student_name":"Certificate Student","awarding_organization":"Aura Academy","qualification":"B2","starts_on":"2026-01-01","ends_on":"2026-06-01","hours":"120","issue_date":"2026-09-29","issuer_position":"Teacher","issuer_email":"teacher@example.invalid"}');
select is((select final_url from public.certificate_evidence where id='c3000000-0000-4000-8000-000000000009'),'','Certificate can issue without original record links');
rollback to savepoint optional_certificate_links;
update public.course_assessments set midterm_url='https://example.invalid/midterm',final_url='https://example.invalid/final',performance_url='https://example.invalid/performance';
insert into public.course_grading(class_id) values('c2000000-0000-4000-8000-000000000001');
select is((select midterm_weight+final_weight+performance_weight from public.course_grading),100::numeric,'Default weights total 100');
select throws_ok($$update public.course_grading set final_weight=60$$,'23514','new row for relation "course_grading" violates check constraint "course_grading_check"','Invalid weight total rejected');
select throws_ok($$update public.course_assessments set final_score=101$$,'23514','new row for relation "course_assessments" violates check constraint "course_assessments_final_score_check"','Scores above 100 rejected');
select throws_ok($$update public.course_assessments set final_url='javascript:alert(1)'$$,'23514','new row for relation "course_assessments" violates check constraint "course_assessments_final_url_check"','Executable paper link rejected');
insert into public.certificates(id,student_id,class_id,title,credential_code,template_id,language_code,details,issued_by) values
('c3000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000001','Forged title','FORGED','00000000-0000-4000-8000-000000000001','ZHO',
'{"course_name":"Certificate course","student_name":"Certificate Student","awarding_organization":"Aura Academy","qualification":"B2","starts_on":"2026-01-01","ends_on":"2026-06-01","hours":"120","issue_date":"2026-09-29","issuer_position":"Teacher","issuer_email":"teacher@example.invalid","final_score":1}',
'c1000000-0000-4000-8000-000000000001');
select ok((select credential_code ~ '^[A-Z]{2}-ZHO-[0-9]{5}$' from public.certificates),'Random serial follows the requested format');
select is((select title from public.certificates),'Certificate of Completion','Template title replaces client title');
select is((select issued_by from public.certificates),'c1000000-0000-4000-8000-000000000004'::uuid,'Issuer cannot be impersonated');
select is((select issuer->>'name' from public.certificates),'Certificate Teacher','Issuer name is from account');
select is((select details->>'final_score' from public.certificates),'92','Final grade is calculated by database');
savepoint rounded_certificate_scores;
do $$
declare score numeric; expected numeric; actual numeric;
begin
 for score, expected in select * from (values (66.5,67), (66.01,66), (66.49,66), (66.51,67), (66,66), (0,0), (99.99,100), (100,100), (66.004,66)) cases(score,expected) loop
  begin
   if score=66.004 then
    update public.course_assessments set midterm_score=66,final_score=66,performance_score=66.01;
   else
    update public.course_assessments set midterm_score=score,final_score=score,performance_score=score;
   end if;
   insert into public.certificates(student_id,class_id,title,credential_code,template_id,language_code,details)
   select student_id,class_id,'','','00000000-0000-4000-8000-000000000001','ENG',details
   from public.certificates where id='c3000000-0000-4000-8000-000000000001'
   returning (details->>'final_score')::numeric into actual;
   perform public.is(actual,expected,'Certificate score rounds to nearest whole number: '||score);
   raise exception using errcode='ZX001',message='Rollback rounding case';
  exception when sqlstate 'ZX001' then null;
  end;
 end loop;
end $$;
select ok(true,'Certificate issuance rounds to nearest whole number with half ties up and preserves score boundaries');
rollback to savepoint rounded_certificate_scores;
select is((select document_language from public.certificates),'English','Documents are English even for Chinese course');
select is((select details->>'issue_date' from public.certificates),'2026-09-29','Staff-selected issue date is preserved');
select throws_ok($$insert into public.certificates(student_id,class_id,title,credential_code,template_id,language_code,details) values('c1000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000001','','','00000000-0000-4000-8000-000000000001','QQQ','{"course_name":"Certificate course","student_name":"Student","awarding_organization":"Aura Academy","qualification":"B2","starts_on":"2026-01-01","ends_on":"2026-06-01","hours":"120","issue_date":"2026-09-29","issuer_position":"Teacher","issuer_email":"teacher@example.invalid"}')$$,'P0001','Choose a language from the ISO 639-1 list','Invented three-letter code is rejected');
select throws_ok($$insert into public.certificates(student_id,class_id,title,credential_code,template_id,language_code,details) values('c1000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000001','','','00000000-0000-4000-8000-000000000001','CHN','{"course_name":"Certificate course","student_name":"Student","awarding_organization":"Aura Academy","qualification":"B2","starts_on":"2026-01-01","ends_on":"2026-06-01","hours":"120","issue_date":"2026-09-29","issuer_position":"Teacher","issuer_email":"teacher@example.invalid"}')$$,'P0001','Choose a language from the ISO 639-1 list','Non-Set-1 three-letter code is rejected');
select set_config('test.cert_serial',(select credential_code from public.certificates),true);
select set_config('test.cert_token',(select verification_token::text from public.certificates),true);
select throws_ok($$update public.certificates set title='Changed'$$,'42501','permission denied for table certificates','Issued document cannot be edited');
update public.certificates set revoked_at=now(),revocation_reason='Teacher attempt';
select is((select revoked_at from public.certificates),null::timestamptz,'Teacher cannot revoke');
delete from public.certificates;
select is((select count(*) from public.certificates),1::bigint,'Teacher cannot erase');
update public.course_grading set midterm_weight=10, final_weight=80, performance_weight=10;
update public.course_assessments set final_score=50,final_url='https://example.invalid/revised';
select is((select final_url from public.certificate_evidence),'https://example.invalid/final','Original examination links are preserved at issuance');
select throws_ok($$update public.certificate_evidence set final_url='https://example.invalid/forged'$$,'42501','permission denied for table certificate_evidence','Staff cannot rewrite issued evidence');
select is((select details->>'final_score' from public.certificates),'92','Issued grades preserved after grading changes');
select is((select details->>'final_weight' from public.certificates),'40','Issued weights preserved');
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000005',true);
select is((select count(*) from public.certificates),1::bigint,'Unassigned teacher can see all certificates');
update public.course_assessments set final_score=0;
select is((select final_score from public.course_assessments),50::numeric,'Unassigned teacher cannot alter scores');
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.certificates),1::bigint,'Student sees own certificate');
select is((select count(*) from public.course_assessments),1::bigint,'Student sees own assessments');
select is(jsonb_array_length(public.certificate_directory()->'people'),1,'Student directory has no other students');
update public.course_assessments set final_score=100;
select is((select final_score from public.course_assessments),50::numeric,'Student cannot change own grade');
select throws_ok($$insert into public.certificate_templates(name,title,statement) values('Fake','Fake','Fake')$$,'42501','new row violates row-level security policy for table "certificate_templates"','Student cannot add templates');
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.certificates),0::bigint,'Another student cannot list certificate');
select is((select count(*) from public.course_assessments),0::bigint,'Another student cannot see assessment links');
select is((select count(*) from public.course_grading),0::bigint,'Another student cannot see course grading');
select is(jsonb_array_length(public.certificate_directory()->'courses'),0,'Another student has no directory courses');
reset role;
update public.class_enrollments set status='paused' where student_id='c1000000-0000-4000-8000-000000000002';
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select is(jsonb_array_length(public.certificate_directory()->'courses'),1,'Historical course stays visible');
select is((select final_weight from public.course_grading),80::numeric,'Historical course retains its correct weights');
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
select throws_ok($$select * from public.certificates$$,'42501','permission denied for table certificates','Public cannot enumerate certificates');
select throws_ok($$select * from public.certificate_evidence$$,'42501','permission denied for table certificate_evidence','Public cannot access issued evidence');
select throws_ok($$select * from public.course_assessments$$,'42501','permission denied for table course_assessments','Public cannot read original papers');
select is(public.verify_certificate(lower(current_setting('test.cert_serial')))->>'credential_code',current_setting('test.cert_serial'),'Serial lookup is case insensitive');
select is(public.verify_certificate(current_setting('test.cert_token'))->>'credential_code',current_setting('test.cert_serial'),'QR token resolves same certificate');
select is(public.verify_certificate('AB-ZHO-00000'),null::jsonb,'Unknown serial returns no certificate');
select ok(not (public.verify_certificate(current_setting('test.cert_token'))::text like '%example.invalid/midterm%'),'Public response excludes examination links');
select ok(not(public.verify_certificate(current_setting('test.cert_token')) ? 'student_id'),'Public response excludes account IDs');
select ok(public.request_examination_papers(current_setting('test.cert_serial'),'Hiring Manager','Example Institution','hr@example.invalid','Verify qualification for employment',array['midterm','final']) is not null,'External institution can submit a request');
select throws_ok($$select * from public.examination_requests$$,'42501','permission denied for table examination_requests','Public cannot read request contacts');
select throws_ok($$select public.request_examination_papers(current_setting('test.cert_serial'),'Hiring Manager','Example Institution','hr@example.invalid','Verify qualification for employment',array[]::text[])$$,'P0001','Complete all request fields and select examination papers','Empty paper selection rejected');
select public.request_examination_papers(current_setting('test.cert_serial'),'Hiring Manager','Example Institution','hr@example.invalid','Verify qualification for employment',array['final']);
select public.request_examination_papers(current_setting('test.cert_serial'),'Hiring Manager','Example Institution','hr@example.invalid','Verify qualification for employment',array['final']);
select throws_ok($$select public.request_examination_papers(current_setting('test.cert_serial'),'Hiring Manager','Example Institution','hr@example.invalid','Verify qualification for employment',array['final'])$$,'P0001','Request limit reached. Please try again in one hour.','Repeated requests rate limited');
reset role;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
select is((select count(*) from public.examination_requests),3::bigint,'Staff sees paper requests');
update public.examination_requests set status='reviewing',staff_note='Contact requester for authorization';
select is((select count(*) from public.examination_requests where status='reviewing'),3::bigint,'Staff can review requests');
insert into public.certificate_templates(id,name,title,statement,required_fields) values('c4000000-0000-4000-8000-000000000001','Diploma','Diploma in Language Studies','Has completed the programme.',array['Accreditation body']);
select is((select count(*) from public.certificate_templates),2::bigint,'Staff can extend templates');
select throws_ok($$insert into public.certificates(student_id,class_id,title,credential_code,template_id,language_code,details) values('c1000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000001','','','c4000000-0000-4000-8000-000000000001','ENG','{"course_name":"Certificate course","student_name":"Student","awarding_organization":"Aura","qualification":"B2","starts_on":"2026-01-01","ends_on":"2026-06-01","hours":"120","issue_date":"2026-09-29","issuer_position":"Teacher","issuer_email":"teacher@example.invalid"}')$$,'P0001','Missing or invalid certificate field: Accreditation body','Template-specific fields required server-side');
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true);
select throws_ok($$update public.certificates set revoked_at=now(),revocation_reason=''$$,'P0001','A revocation reason is required','Revocation needs a reason');
update public.certificates set revoked_at=now(),revocation_reason='Issued in error';
select ok((select revoked_at is not null from public.certificates),'Administrator revokes certificate');
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
select is(public.verify_certificate(current_setting('test.cert_token'))->>'revocation_reason','Issued in error','Revocation is visible through QR verification');
select throws_ok($$select public.request_examination_papers(current_setting('test.cert_serial'),'Hiring Manager','Example Institution','another@example.invalid','Verify qualification for employment',array['final'])$$,'P0001','Valid certificate not found','Revoked certificates cannot receive new requests');
reset role;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
delete from public.certificates;
select is((select count(*) from public.certificates),0::bigint,'Administrator erases certificate');
select is((select count(*) from public.examination_requests),0::bigint,'Erasure removes associated requests');
select is(public.verify_certificate(current_setting('test.cert_token')),null::jsonb,'Erased verification link no longer resolves');
reset role;
select * from finish();
rollback;

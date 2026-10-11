begin;
select no_plan();
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
('ea000000-0000-4000-8000-000000000001','erase-admin@example.invalid','{"role":"admin"}','{}'),
('ea000000-0000-4000-8000-000000000002','erase-student@example.invalid','{"role":"student"}','{}'),
('ea000000-0000-4000-8000-000000000003','erase-teacher@example.invalid','{"role":"teacher"}','{}');
update public.profiles set status='active' where id::text like 'ea000000-%';

insert into private.course_platform_records(kind,id,course_id,data)
select 'courses',id,id,jsonb_build_object('id',id,'name',name,'start','2026-01-01','end','2026-12-31',
  'timezone','UTC','status','active','endRule','date','target',0,'dueDays',0,
  'subjects',jsonb_build_array(jsonb_build_object('id','shared-subject','name','Erasure shared subject')))
from (values ('erase','Erase me'),('keep','Keep me')) c(id,name);
insert into private.course_platform_records(kind,id,course_id,student_id,data)
select 'enrollments',id||'-enrollment',id,'ea000000-0000-4000-8000-000000000002',
 jsonb_build_object('id',id||'-enrollment','courseId',id,'studentId','ea000000-0000-4000-8000-000000000002','from','2026-01-01','until',null,'pauses','[]'::jsonb)
from (values ('erase'),('keep')) c(id);
insert into private.course_platform_records(kind,id,course_id,data)
select 'sessions',id||'-lesson',id,jsonb_build_object('id',id||'-lesson','courseId',id,'subjectId','shared-subject',
 'date','2026-09-01','startsAt','2026-09-01T12:00:00Z','timezone','UTC','minutes',60,'status','delivered',
 'teachers',jsonb_build_array('ea000000-0000-4000-8000-000000000003'),'attendance',
 jsonb_build_object('ea000000-0000-4000-8000-000000000002',jsonb_build_object('status','present','charge',true)))
from (values ('erase'),('keep')) c(id);
select private.sync_course_projection(public.course_platform_snapshot(),'ea000000-0000-4000-8000-000000000001');
select set_config('aura.course_projection','on',true);
insert into public.subject_schedule_slots(id,class_id,class_subject_id,teaching_assignment_id,day_of_week,starts_at,effective_from)
select 'ea200000-0000-4000-8000-000000000001',cs.class_id,cs.id,a.id,1,'12:00','2026-01-01'
from public.class_subjects cs join public.teaching_assignments a on a.class_subject_id=cs.id
where cs.class_id=private.course_platform_uuid('erase');
insert into public.schedule_changes(id,slot_id,effective_from,settings,reason) values
('ea200000-0000-4000-8000-000000000002','ea200000-0000-4000-8000-000000000001','2026-01-01','{}','Fixture');
insert into private.schedule_change_audit(request_id,preview,teacher_snapshots) values
('ea200000-0000-4000-8000-000000000002','{}','[]');
insert into private.lesson_cancellation_audit(request_id,lesson_id,reason,result) values
('ea200000-0000-4000-8000-000000000003',private.course_platform_uuid('erase-lesson'),'Fixture','{}');
update public.lessons set makeup_for_lesson_id=private.course_platform_uuid('erase-lesson') where id=private.course_platform_uuid('keep-lesson');
select set_config('aura.course_projection','',true);
insert into private.course_platform_records(kind,id,course_id,data)
select kind,'erase-'||kind,'erase',jsonb_build_object('id','erase-'||kind,'courseId','erase')
from unnest(array['plans','terms','obligations','rates','earnings','outbox']) kind;
insert into private.course_platform_records(kind,id,data) values
('resources','shared-room','{"id":"shared-room","name":"Room","capacity":20,"bufferMinutes":0}'),
('events','own-receipt','{"id":"own-receipt","kind":"receipt","status":"settled","amount":100,"currency":"AED","legs":[{"courseId":"erase","studentId":"ea000000-0000-4000-8000-000000000002","amount":100,"currency":"AED"}]}'),
('events','shared-receipt','{"id":"shared-receipt","kind":"receipt","status":"settled","amount":300,"currency":"AED","source":null,"legs":[{"courseId":"erase","studentId":"ea000000-0000-4000-8000-000000000002","amount":100,"currency":"AED"},{"courseId":"keep","studentId":"ea000000-0000-4000-8000-000000000002","amount":200,"currency":"AED"}]}'),
('events','shared-refund','{"id":"shared-refund","kind":"refund","status":"settled","amount":50,"currency":"AED","source":"shared-receipt","legs":[{"courseId":"keep","studentId":"ea000000-0000-4000-8000-000000000002","amount":-50,"currency":"AED"}]}'),
('events','shared-transfer','{"id":"shared-transfer","kind":"transfer","status":"settled","amount":25,"currency":"AED","source":null,"legs":[{"courseId":"erase","studentId":"ea000000-0000-4000-8000-000000000002","amount":-25,"currency":"AED"},{"courseId":"keep","studentId":"ea000000-0000-4000-8000-000000000002","amount":25,"currency":"AED"}]}'),
('audit','own-audit','{"id":"own-audit","command":{"id":"own-audit","type":"course.edit","courseId":"erase","data":{}}}'),
('audit','create-audit','{"id":"create-audit","command":{"id":"create-audit","type":"course.create","data":{"id":"erase"}}}'),
('audit','shared-transfer','{"id":"shared-transfer","command":{"id":"shared-transfer","type":"credit.transfer","courseId":"erase","data":{"toCourseId":"keep"}}}'),
('audit','keep-audit','{"id":"keep-audit","command":{"id":"keep-audit","type":"course.edit","courseId":"keep","data":{}}}'),
('audit','shared-enrollment-transfer','{"id":"shared-enrollment-transfer","command":{"id":"shared-enrollment-transfer","type":"enrollment.transfer","courseId":"erase","data":{"toCourseId":"keep","studentId":"ea000000-0000-4000-8000-000000000002"}}}'),
('drafts','mixed-draft','{"id":"mixed-draft","actor":"ea000000-0000-4000-8000-000000000001","revision":0,"commands":[{"id":"a","type":"course.edit","courseId":"erase","data":{}},{"id":"b","type":"course.edit","courseId":"keep","data":{}},{"id":"c","type":"session.outcome","data":{"id":"erase-lesson"}}]}'),
('drafts','own-draft','{"id":"own-draft","commands":[{"id":"d","type":"course.edit","courseId":"erase","data":{}}]}');
insert into private.course_platform_records(kind,id,data) values
('drafts','unrelated-empty-draft','{"id":"unrelated-empty-draft","actor":"ea000000-0000-4000-8000-000000000001","revision":0,"commands":[]}');

-- No foreign key would otherwise remove inbox notices or shared JSON snapshots.
insert into public.monthly_reports(id,student_id,class_id,period_start,required_subjects) values
('ea100000-0000-4000-8000-000000000001','ea000000-0000-4000-8000-000000000002',private.course_platform_uuid('erase'),'2026-09-01','[]'),
('ea100000-0000-4000-8000-000000000002','ea000000-0000-4000-8000-000000000002',null,'2026-08-01',jsonb_build_array(jsonb_build_object('class_id',private.course_platform_uuid('erase')),jsonb_build_object('class_id',private.course_platform_uuid('keep')))),
('ea100000-0000-4000-8000-000000000003','ea000000-0000-4000-8000-000000000002',null,'2026-07-01',jsonb_build_array(jsonb_build_object('class_id',private.course_platform_uuid('erase')))),
('ea100000-0000-4000-8000-000000000004','ea000000-0000-4000-8000-000000000002',null,'2026-06-01','[]');
insert into public.monthly_report_versions(id,report_id,revision,snapshot)
select id,id,1,jsonb_build_object('subjects',required_subjects) from public.monthly_reports where id::text like 'ea100000-%';
insert into public.monthly_report_reconciliations(report_id,previous_subjects,required_subjects,reason)
select id,required_subjects,required_subjects,'Fixture' from public.monthly_reports where id='ea100000-0000-4000-8000-000000000002';
insert into public.monthly_report_reconciliations(report_id,previous_subjects,required_subjects,reason) values
('ea100000-0000-4000-8000-000000000004',jsonb_build_array(jsonb_build_object('class_id',private.course_platform_uuid('erase'))),'[]','Fixture');
alter table public.payments disable trigger validate_student_payment;
insert into public.payments(student_id,class_id,amount,description) values
('ea000000-0000-4000-8000-000000000002',private.course_platform_uuid('erase'),100,'Cohort payment'),
('ea000000-0000-4000-8000-000000000002',null,200,'Shared account payment');
alter table public.payments enable trigger validate_student_payment;
-- Seed historical certificate snapshots; issuance validation is tested separately.
alter table public.certificates disable trigger user;
insert into public.certificates(student_id,class_id,title,credential_code) values
('ea000000-0000-4000-8000-000000000002',private.course_platform_uuid('erase'),'Owned certificate','erase-owned'),
('ea000000-0000-4000-8000-000000000002',private.course_platform_uuid('keep'),'Kept certificate','erase-kept');
alter table public.certificates enable trigger user;
insert into public.certificate_evidence(id,midterm_url,final_url,performance_url)
select id,'https://example.invalid/midterm','https://example.invalid/final','https://example.invalid/performance'
from public.certificates where credential_code in ('erase-owned','erase-kept');
insert into public.notifications(recipient_id,kind,event_key,title,body,target) values
('ea000000-0000-4000-8000-000000000002','homework','erase-owned','Owned','Owned',jsonb_build_object('lesson',private.course_platform_uuid('erase-lesson'))),
('ea000000-0000-4000-8000-000000000002','monthly_report','erase-report','Owned report','Owned',jsonb_build_object('report','ea100000-0000-4000-8000-000000000001')),
('ea000000-0000-4000-8000-000000000002','monthly_report','erase-shared-report','Shared report','Shared',jsonb_build_object('report','ea100000-0000-4000-8000-000000000002')),
('ea000000-0000-4000-8000-000000000002','homework','erase-kept','Kept','Kept',jsonb_build_object('lesson',private.course_platform_uuid('keep-lesson')));
select ok(not has_function_privilege('authenticated','public.course_platform_erase(uuid,text,bigint,text)','execute'),'Browser cannot directly erase via privileged RPC');
select ok(not has_function_privilege('anon','public.course_platform_erase(uuid,text,bigint,text)','execute'),'Anonymous callers cannot erase');
select ok(has_function_privilege('service_role','public.course_platform_erase(uuid,text,bigint,text)','execute'),'Edge service can erase after authentication');
select throws_ok($$select public.course_platform_erase('ea000000-0000-4000-8000-000000000003','erase',0,'Erase me')$$,'P0001','Active administrator access required','Teacher cannot erase');
select throws_ok($$select public.course_platform_erase('ea000000-0000-4000-8000-000000000002','erase',0,'Erase me')$$,'P0001','Active administrator access required','Student cannot erase');
select throws_ok($$select public.course_platform_erase(null,'erase',0,'Erase me')$$,'P0001','Active administrator access required','Maintenance cannot erase');
select throws_ok($$select public.course_platform_erase('ea000000-0000-4000-8000-000000000001','erase',1,'Erase me')$$,'P0001','The cohort or financial data changed. Refresh and confirm erasure again','Stale erasure cannot delete newer data');
select throws_ok($$select public.course_platform_erase('ea000000-0000-4000-8000-000000000001','erase',0,'Wrong name')$$,'P0001','Type the cohort name to confirm','Confirmation is checked at the database');
update public.profiles set status='paused' where id='ea000000-0000-4000-8000-000000000001';
select throws_ok($$select public.course_platform_erase('ea000000-0000-4000-8000-000000000001','erase',0,'Erase me')$$,'P0001','Active administrator access required','Inactive administrator cannot erase');
update public.profiles set status='active' where id='ea000000-0000-4000-8000-000000000001';
select is((public.course_platform_snapshot()->>'revision')::integer,0,'Rejected erasures do not mutate revision');
-- Fail late, after ledger and lesson cleanup, to prove the whole operation rolls back.
create temporary table erasure_before as select public.course_platform_snapshot() snapshot;
create function private.reject_test_erasure() returns trigger language plpgsql as $$
begin raise exception 'Erasure rollback fixture'; end $$;
create trigger zz_reject_test_erasure before delete on public.classes for each row execute function private.reject_test_erasure();
select throws_ok($$select public.course_platform_erase('ea000000-0000-4000-8000-000000000001','erase',0,'Erase me')$$,'P0001','Erasure rollback fixture','Late failure rolls back erasure');
select is(public.course_platform_snapshot(),(select snapshot from erasure_before),'Late failure preserves the entire engine snapshot');
select ok(exists(select 1 from public.lesson_homework where lesson_id=private.course_platform_uuid('erase-lesson')),'Late failure restores portal homework');
select ok(exists(select 1 from public.certificates where credential_code='erase-owned'),'Late failure restores certificates');
select is((select count(*)::integer from public.notifications where event_key like 'erase-%'),4,'Late failure restores notifications');
drop trigger zz_reject_test_erasure on public.classes;
drop function private.reject_test_erasure();
select public.course_platform_erase('ea000000-0000-4000-8000-000000000001','erase',0,'Erase me');
select is((public.course_platform_snapshot()->>'revision')::integer,1,'Erasure advances revision once');
select ok(not exists(select 1 from private.course_platform_records where course_id='erase'),'Every directly owned engine collection is erased');
select ok(not exists(select 1 from public.classes where course_platform_id='erase'),'Relational cohort erased');
select ok(not exists(select 1 from public.lessons where id=private.course_platform_uuid('erase-lesson')),'Lessons erased');
select ok(not exists(select 1 from public.lesson_homework where lesson_id=private.course_platform_uuid('erase-lesson')),'Homework erased');
select ok(not exists(select 1 from public.attendance where lesson_id=private.course_platform_uuid('erase-lesson')),'Attendance erased');
select ok(not exists(select 1 from public.class_enrollments where class_id=private.course_platform_uuid('erase')),'Enrollments erased');
select ok(not exists(select 1 from public.class_subjects where class_id=private.course_platform_uuid('erase')),'Cohort subject links erased');
select ok(not exists(select 1 from public.subject_schedule_slots where id='ea200000-0000-4000-8000-000000000001'),'Restrictive timetable reference erased');
select ok(not exists(select 1 from public.schedule_changes where id='ea200000-0000-4000-8000-000000000002'),'Dated schedule change erased');
select ok(not exists(select 1 from private.schedule_change_audit where request_id='ea200000-0000-4000-8000-000000000002'),'Schedule change audit erased');
select ok(not exists(select 1 from private.lesson_cancellation_audit where request_id='ea200000-0000-4000-8000-000000000003'),'Cancellation audit erased');
select ok((select makeup_for_lesson_id is null from public.lessons where id=private.course_platform_uuid('keep-lesson')),'Other cohort lesson kept with deleted predecessor detached');
select ok(not exists(select 1 from private.course_platform_records where id in ('own-receipt','own-audit','create-audit','own-draft')),'Exclusive payments, audit and drafts erased');
select is((select data->'commands' from private.course_platform_records where kind='drafts' and id='mixed-draft'),'[{"id":"b","type":"course.edit","courseId":"keep","data":{}}]'::jsonb,'Shared drafts retain only unrelated commands');
select ok(exists(select 1 from private.course_platform_records where kind='drafts' and id='unrelated-empty-draft'),'Unrelated empty draft is preserved');
select is((select data->>'amount' from private.course_platform_records where kind='events' and id='shared-receipt'),'200','Receipt amount follows surviving allocation');
select is((select jsonb_array_length(data->'legs') from private.course_platform_records where kind='events' and id='shared-receipt'),1,'Erased payment allocation removed');
select is((select data->>'source' from private.course_platform_records where id='shared-refund'),'shared-receipt','Shared refund retains its source');
select is((select data->'legs'->0->>'amount' from private.course_platform_records where kind='events' and id='shared-transfer'),'25','Other cohort transfer funding is preserved');
select ok(exists(select 1 from private.course_platform_records where kind='audit' and id='shared-transfer'),'Shared financial audit retained');
select ok(exists(select 1 from private.course_platform_records where kind='audit' and id='keep-audit'),'Unrelated audit retained');
select is((select data->'command'->>'courseId' from private.course_platform_records where kind='audit' and id='shared-enrollment-transfer'),'keep','Shared student transfer history retained without erased cohort references');
select is((select count(*)::integer from public.profiles where id::text like 'ea000000-%'),3,'Student, teacher and administrator accounts retained');
select ok(exists(select 1 from public.subjects where name='Erasure shared subject'),'Shared subject catalog retained');
select ok(exists(select 1 from private.course_platform_records where kind='resources' and id='shared-room'),'Shared room retained');
select ok(exists(select 1 from public.lesson_homework where lesson_id=private.course_platform_uuid('keep-lesson')),'Other cohort homework retained');
select is((select count(*)::integer from public.payments where student_id='ea000000-0000-4000-8000-000000000002'),1,'Only cohort-specific legacy payments erased');
select ok(not exists(select 1 from public.certificates where credential_code='erase-owned'),'Certificates erased rather than detached');
select ok(exists(select 1 from public.certificates where credential_code='erase-kept'),'Other cohort certificates retained');
select is((select count(*)::integer from public.certificate_evidence e join public.certificates c on c.id=e.id where c.credential_code like 'erase-%'),1,'Certificate evidence follows owned certificate erasure');
select is((select count(*)::integer from public.monthly_reports where id::text like 'ea100000-%'),1,'Owned and exclusive legacy reports erased');
select is((select jsonb_array_length(required_subjects) from public.monthly_reports where id='ea100000-0000-4000-8000-000000000002'),1,'Combined report retains other cohort checklist');
select is((select snapshot->'subjects'->0->>'class_id' from public.monthly_report_versions where id='ea100000-0000-4000-8000-000000000002'),private.course_platform_uuid('keep')::text,'Published combined report pruned');
select is((select jsonb_array_length(previous_subjects) from public.monthly_report_reconciliations where report_id='ea100000-0000-4000-8000-000000000002'),1,'Shared reconciliation pruned');
select is((select count(*)::integer from public.notifications where event_key like 'erase-%'),2,'Owned notices erased; other and shared report notices retained');
-- Existing commit protections remain enabled after erasure.
select throws_ok($$select public.course_platform_commit('ea000000-0000-4000-8000-000000000001',1,
 jsonb_set(jsonb_set(public.course_platform_snapshot(),'{revision}','2'),'{events}','[]'))$$,'P0001','Historical records cannot be deleted','Normal commits still cannot delete shared history');
select is((public.course_platform_snapshot()->>'revision')::integer,1,'Failed commit rolls back after erasure');
select throws_ok($$select public.course_platform_draft('ea000000-0000-4000-8000-000000000001','stale',0,'[]')$$,'P0001','The cohort or financial data changed. Refresh before saving this draft','In-flight draft cannot overwrite erased data');
select throws_ok($$select public.course_platform_draft('ea000000-0000-4000-8000-000000000001','stale',1,'[{"id":"stale","type":"course.edit","courseId":"erase","data":{}}]')$$,'P0001','A cohort in this draft no longer exists. Refresh before saving','Other browser tab cannot restore deleted cohort commands');
select public.course_platform_draft('ea000000-0000-4000-8000-000000000001','fresh',1,'[{"id":"fresh","type":"course.edit","courseId":"keep","data":{}}]');
select ok(exists(select 1 from private.course_platform_records where kind='drafts' and id='fresh'),'Surviving cohort drafts still save');
select public.course_platform_draft('ea000000-0000-4000-8000-000000000001','new',1,'[{"id":"create","type":"course.create","data":{"id":"new-cohort"}},{"id":"edit","type":"course.edit","courseId":"new-cohort","data":{}}]');
select ok(exists(select 1 from private.course_platform_records where kind='drafts' and id='new'),'New cohort configuration can be saved in one draft');
select * from finish();
rollback;

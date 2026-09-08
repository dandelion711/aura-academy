begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('d1000000-0000-4000-8000-000000000001','dates-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Dates admin"}'),
('d1000000-0000-4000-8000-000000000002','dates-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Dates teacher"}'),
('d1000000-0000-4000-8000-000000000003','dates-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Dates student"}'),
('d1000000-0000-4000-8000-000000000004','dates-other@example.invalid',now(),'{"role":"student"}','{"full_name":"Dates other"}');
insert into public.classes(id,name,level) values ('d2000000-0000-4000-8000-000000000001','Dates cohort','B2');
insert into public.class_teachers(class_id,teacher_id) values ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002');
insert into public.class_enrollments(class_id,student_id,enrolled_at) values
('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000003','2020-01-01'),
('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000004','2020-01-01');
insert into public.subjects(id,name) values ('d3000000-0000-4000-8000-000000000001','Dates subject');
insert into public.class_subjects(id,class_id,subject_id) values ('d4000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000001');
insert into public.teaching_assignments(id,class_subject_id,teacher_id) values ('d5000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002');

-- Use the public preview/save contract, including authentication and stale previews.
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-01-29');
create temporary table request(change jsonb, token text);
insert into request(change) values (jsonb_build_object('kind','create','class_id','d2000000-0000-4000-8000-000000000001',
  'class_subject_id','d4000000-0000-4000-8000-000000000001','teaching_assignment_id','d5000000-0000-4000-8000-000000000001',
  'day_of_week',extract(dow from date '2099-01-01'),'starts_at','17:00','duration_minutes',60,'timezone','Asia/Dubai',
  'effective_from','2099-01-15','effective_until',null,'repeat_weeks',1,'paused',false,'historical',false,'reason','Second weekly lesson begins mid-month'));
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select is((select jsonb_array_length(public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->'rows') from request),3,'Preview only includes occurrences after the effective date');
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,'d7000000-0000-4000-8000-000000000001',token) from request;
select is((select count(*) from public.lessons),3::bigint,'Adding a weekly lesson does not backfill earlier cohort weeks');
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,'d7000000-0000-4000-8000-000000000001',token) from request;
select is((select count(*) from public.lessons),3::bigint,'Retry is idempotent');
create temporary table original as select id,occurrence_on,starts_at from public.lessons;
update request set change=change||'{"kind":"change","starts_at":"19:00","effective_from":"2099-01-22","effective_until":"2099-01-29","reason":"One week later start"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,'d7000000-0000-4000-8000-000000000002',token) from request;
select is((select count(*) from public.lessons),3::bigint,'A time change does not duplicate lessons');
select is((select starts_at from public.lessons where occurrence_on='2099-01-22'),'2099-01-22 15:00Z'::timestamptz,'Change applies during its date range');
select is((select starts_at from public.lessons where occurrence_on='2099-01-29'),'2099-01-29 13:00Z'::timestamptz,'Original time resumes after a temporary change');
select is((select count(*) from public.lessons l join original o using(id)),3::bigint,'Moved lessons retain their IDs');
select throws_ok($$select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,'d7000000-0000-4000-8000-000000000003',token) from request$$,'P0001','The schedule changed. Review a fresh preview before saving','Stale previews cannot overwrite a later change');
update public.billing_accounts set default_lesson_price=100,discounted_lesson_price=80 where student_id='d1000000-0000-4000-8000-000000000003';
insert into public.payments(student_id,amount,currency,description) values ('d1000000-0000-4000-8000-000000000003',160,'USD','Two lessons');
insert into public.attendance(lesson_id,student_id,status) select id,'d1000000-0000-4000-8000-000000000003','present' from public.lessons where occurrence_on='2099-01-22';
update request set change=change||'{"paused":true,"reason":"Holiday"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,'d7000000-0000-4000-8000-000000000004',token) from request;
select is((select count(*) from public.lessons where status='scheduled'),2::bigint,'A holiday excludes the occurrence');
select is((select count(*) from public.attendance),1::bigint,'Holiday retains attendance');
select is((select paid_through from public.billing_accounts where student_id='d1000000-0000-4000-8000-000000000003'),'2099-01-29'::date,'Holiday releases payment credit to the next lesson');
update request set change=change||jsonb_build_object('kind','exception','paused',true,'lesson_id',(select id from public.lessons where occurrence_on='2099-01-29'),
  'effective_from','2099-01-29','effective_until',null,'new_starts_at','2099-01-29T13:00:00Z','historical',true,'reason','Cancel only this lesson');
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,'d7000000-0000-4000-8000-000000000005',token) from request;
update request set change=change||'{"kind":"change","historical":false,"paused":false,"effective_from":"2099-01-15","starts_at":"20:00","reason":"Permanent later time"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,'d7000000-0000-4000-8000-000000000006',token) from request;
select is((select status::text from public.lessons where occurrence_on='2099-01-29'),'cancelled','Cancellation survives a recurring time change');
select is((select count(*) from public.lessons),3::bigint,'Cancellation is not replaced by a new timestamp');
select is((select count(*) from public.attendance),1::bigint,'Restored holiday retains attendance');
select throws_ok($$delete from public.subject_schedule_slots$$,'42501','permission denied for table subject_schedule_slots','Clients cannot hard-delete a weekly series');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
select throws_ok($$select public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change) from request$$,'P0001','Only administrators can change schedules','Teachers cannot change schedules');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
update request set change=change||'{"effective_from":"2020-01-01","reason":"Historical correction"}'::jsonb;
select throws_ok($$select public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change) from request$$,'P0001','Review and confirm this historical correction','Historical changes require explicit acknowledgement');

-- Weekly day/duration changes preserve identity; alternating weeks remove only their own dates.
update request set change=change||jsonb_build_object('effective_from','2099-01-15','effective_until',null,'historical',false,
  'day_of_week',(extract(dow from date '2099-01-15')::int+1)%7,'duration_minutes',90,'repeat_weeks',2,'reason','Alternating weeks and new weekday');
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,'d7000000-0000-4000-8000-000000000007',token) from request;
select is((select duration_minutes from public.lessons where occurrence_on='2099-01-15'),90,'Duration changes on the existing occurrence');
select is((select status::text from public.lessons where occurrence_on='2099-01-22'),'cancelled','Alternating weeks omit the intervening week');
select is((select count(*) from public.lessons l join original o using(id)),3::bigint,'Weekday changes preserve all original IDs');
-- A single moved lesson remains at its exceptional time on regeneration.
update request set change=change||jsonb_build_object('kind','exception','effective_from','2099-01-15',
  'lesson_id',(select id from public.lessons where occurrence_on='2099-01-15'),'new_starts_at','2099-01-17T10:00:00Z','reason','Makeup date');
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,'d7000000-0000-4000-8000-000000000008',token) from request;
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-02-05');
select is((select starts_at from public.lessons where occurrence_on='2099-01-15'),'2099-01-17T10:00:00Z'::timestamptz,'Makeup survives cohort date regeneration');
select is((select count(*) from public.lessons where occurrence_on='2099-01-15'),1::bigint,'Makeup never recreates its original time');
select is((select lesson_price from public.student_lesson_charges where student_id='d1000000-0000-4000-8000-000000000003'
  and lesson_id=(select id from public.lessons where occurrence_on='2099-01-15')),80::numeric,'Moved lesson retains its agreed price');
select is((select count(*) from public.payments where student_id='d1000000-0000-4000-8000-000000000003'),1::bigint,'Schedule changes do not alter receipts');
select ok(not has_table_privilege('authenticated','private.schedule_change_audit','SELECT'),'Financial schedule audit is private');
select ok(not has_function_privilege('anon','public.preview_schedule_change(uuid,jsonb)','EXECUTE'),'Anonymous callers cannot preview schedules');
select ok(not has_function_privilege('authenticated','private.renew_cohort_schedules()','EXECUTE'),'Clients cannot invoke maintenance helpers');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
select ok(not exists(select 1 from public.schedule_changes where settings ? 'preview'),'Public schedule history does not expose billing previews');
select throws_ok($$select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,gen_random_uuid(),token) from request$$,
  'P0001','Only administrators can change schedules','Students cannot save schedule changes');
reset role;
-- A separate historical cohort verifies corrections rather than future-only edits.
insert into public.classes(id,name,level,starts_on,ends_on) values ('d2000000-0000-4000-8000-000000000002','Historical cohort','B2','2020-08-03','2020-08-31');
insert into public.class_teachers(class_id,teacher_id) values ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002');
insert into public.class_subjects(id,class_id,subject_id) values ('d4000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000002','d3000000-0000-4000-8000-000000000001');
insert into public.teaching_assignments(id,class_subject_id,teacher_id,starts_on) values ('d5000000-0000-4000-8000-000000000002','d4000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002','2020-01-01');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
update request set change=jsonb_build_object('kind','create','class_id','d2000000-0000-4000-8000-000000000002',
  'class_subject_id','d4000000-0000-4000-8000-000000000002','teaching_assignment_id','d5000000-0000-4000-8000-000000000002',
  'day_of_week',1,'starts_at','17:00','duration_minutes',60,'timezone','Asia/Dubai','repeat_weeks',1,
  'effective_from','2020-08-03','effective_until',null,'historical',true,'paused',false,'reason','Import verified original timetable');
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000002',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000002',change,'d7000000-0000-4000-8000-000000000009',token) from request;
select is((select count(*) from public.lessons where class_id='d2000000-0000-4000-8000-000000000002'),5::bigint,'Explicit historical import generates verified past occurrences');
update public.lessons set status='completed' where class_id='d2000000-0000-4000-8000-000000000002';
update public.cohort_teacher_payment_rates set hourly_rate=77 where class_id='d2000000-0000-4000-8000-000000000002';
update request set change=change||'{"kind":"change","effective_from":"2020-08-17","starts_at":"19:00","reason":"Verified historical move to 19:00"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000002',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000002',change,'d7000000-0000-4000-8000-000000000010',token) from request;
select is((select count(*) from public.lessons where class_id='d2000000-0000-4000-8000-000000000002'),5::bigint,'Historical time correction creates no duplicate past lessons');
select is((select starts_at from public.lessons where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000002' and occurrence_on='2020-08-10'),
  '2020-08-10T13:00:00Z'::timestamptz,'Historical correction leaves earlier weeks unchanged');
select is((select starts_at from public.lessons where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000002' and occurrence_on='2020-08-17'),
  '2020-08-17T15:00:00Z'::timestamptz,'Historical correction applies at its effective boundary');
select is((select count(*) from public.lessons where class_id='d2000000-0000-4000-8000-000000000002' and status='completed'),5::bigint,'Historical correction preserves completion status');
select is((select max(lt.rate_snapshot) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id
  where l.class_id='d2000000-0000-4000-8000-000000000002'),0::numeric,'Historical time corrections retain the original teacher rate snapshot');

update request set change=change||'{"paused":true,"effective_until":"2020-08-24","reason":"Historical break correction"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000002',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000002',change,'d7000000-0000-4000-8000-000000000015',token) from request;
select is((select status::text from public.lessons where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000002' and occurrence_on='2020-08-17'),'cancelled','Historical break excludes only the reviewed date');
update request set change=change||'{"paused":false,"reason":"Restore verified historical lesson"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000002',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000002',change,'d7000000-0000-4000-8000-000000000016',token) from request;
select is((select status::text from public.lessons where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000002' and occurrence_on='2020-08-17'),'completed','Restoring a historical break retains the original completion state');
update request set change=change||'{"effective_until":null}'::jsonb;
-- Future maintenance must never reinterpret these past lessons.
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000002','2020-08-01','2020-09-01');
select is((select count(*) from public.lessons where class_id='d2000000-0000-4000-8000-000000000002'),5::bigint,'Cohort regeneration does not backfill unrequested history');

-- Replacement teachers must not leave duplicate generated earnings.
reset role;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('d1000000-0000-4000-8000-000000000005','replacement@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Replacement"}'),
('d1000000-0000-4000-8000-000000000006','coteacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Co teacher"}');
insert into public.class_teachers(class_id,teacher_id) values ('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000005');
insert into public.teaching_assignments(id,class_subject_id,teacher_id,starts_on) values
('d5000000-0000-4000-8000-000000000005','d4000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000005','2020-01-01');
set local role authenticated;
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000002','2099-01-01','2099-01-29');
update request set change=change||'{"historical":false,"effective_from":"2099-01-01","teaching_assignment_id":"d5000000-0000-4000-8000-000000000005","reason":"New teacher from January"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000002',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000002',change,'d7000000-0000-4000-8000-000000000011',token) from request;
select is((select count(*) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id
  where l.class_id='d2000000-0000-4000-8000-000000000002' and l.starts_at>now() and lt.teacher_id='d1000000-0000-4000-8000-000000000002'),0::bigint,'Outgoing teacher has no generated future earnings');
select is((select count(*) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id
  where l.class_id='d2000000-0000-4000-8000-000000000002' and l.starts_at<now() and lt.teacher_id='d1000000-0000-4000-8000-000000000002'),5::bigint,'Outgoing teacher retains historical earnings');
reset role;
insert into public.lesson_teachers(lesson_id,teacher_id,rate_snapshot,currency)
select id,'d1000000-0000-4000-8000-000000000006',75,'USD' from public.lessons
where class_id='d2000000-0000-4000-8000-000000000002' and starts_at>now();
set local role authenticated;
update request set change=change||'{"teaching_assignment_id":"d5000000-0000-4000-8000-000000000002","reason":"Original teacher returns"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000002',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000002',change,'d7000000-0000-4000-8000-000000000012',token) from request;
select is((select count(*) from public.lesson_teachers lt join public.lessons l on l.id=lt.lesson_id
  where l.class_id='d2000000-0000-4000-8000-000000000002' and l.starts_at>now() and lt.teacher_id='d1000000-0000-4000-8000-000000000006'),4::bigint,'Explicit co-teachers survive replacement');
update public.teaching_assignments set status='inactive' where id='d5000000-0000-4000-8000-000000000002';
select is((select count(*) from public.lessons where class_id='d2000000-0000-4000-8000-000000000002' and starts_at>now() and teaching_assignment_id is not null),0::bigint,'Ending an assignment removes future generated teacher coverage');

update request set change=change||'{"paused":true,"reason":"End lessons after teacher leaves"}'::jsonb;
select ok((select public.preview_schedule_change('d6000000-0000-4000-8000-000000000002',change)->>'token' is not null from request),'An inactive teacher does not prevent ending their series');
update request set change=change||'{"paused":false}'::jsonb;
-- Open-ended renewal adds the missing horizon while leaving history untouched.
update public.classes set ends_on=null where id='d2000000-0000-4000-8000-000000000002';
reset role;
select private.renew_cohort_schedules();
select ok((select max(starts_at) from public.lessons where class_id='d2000000-0000-4000-8000-000000000002')>'2099-03-01'::timestamptz,'Open-ended schedules extend beyond the previous end date');
create temporary table before_renewal as select count(*) as total from public.lessons;
select private.renew_cohort_schedules();
select is((select count(*) from public.lessons),(select total from before_renewal),'Repeated renewal is idempotent');
select is((select count(*) from public.lessons where class_id='d2000000-0000-4000-8000-000000000002' and starts_at<now()),5::bigint,'Renewal never invents historical lessons');
set local role authenticated;
-- New overlapping slots are reviewable, including time overlap across different series.
update request set change=change||'{"kind":"create","effective_from":"2099-01-01","starts_at":"19:15","teaching_assignment_id":null,"reason":"Review overlapping extra session"}'::jsonb;
select ok((select jsonb_array_length(public.preview_schedule_change('d6000000-0000-4000-8000-000000000003',change)->'conflicts')>0 from request),'Preview warns about overlapping cohort lessons');
-- Bounded initial plans can be extended explicitly and cannot silently backfill.
update request set change=change||'{"starts_at":"22:00","effective_until":"2099-01-15","reason":"Short initial plan"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000003',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000003',change,'d7000000-0000-4000-8000-000000000013',token) from request;
select is((select count(*) from public.lessons where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000003'),2::bigint,'A new bounded plan ends at its exclusive boundary');
update request set change=change||'{"kind":"change","effective_from":"2099-01-15","effective_until":"2099-01-30","reason":"Extend the short plan"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000003',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000003',change,'d7000000-0000-4000-8000-000000000014',token) from request;
select is((select count(*) from public.lessons where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000003'),4::bigint,'Explicit extension generates only the newly requested weeks');

update request set change=change||'{"kind":"create","effective_from":"2099-03-08","effective_until":"2099-03-09","day_of_week":0,"starts_at":"02:30","timezone":"America/New_York","reason":"Clock change check"}'::jsonb;
select throws_ok($$select public.preview_schedule_change('d6000000-0000-4000-8000-000000000004',change) from request$$,
  'P0001','This time is ambiguous or does not exist during a clock change. Choose another time or a dated exception','Recurring changes reject nonexistent local times');
update request set change=change||'{"effective_until":"2099-03-07"}'::jsonb;
select throws_ok($$select public.preview_schedule_change('d6000000-0000-4000-8000-000000000004',change) from request$$,
  'P0001','Choose a valid beginning date and an ending date on or after it','Reversed schedule ranges are rejected');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
select is((select count(*) from public.schedule_changes where slot_id='d6000000-0000-4000-8000-000000000002'),0::bigint,'Students cannot read another cohort schedule history');

select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-01-15');
update request set change=jsonb_build_object('kind','create','class_id','d2000000-0000-4000-8000-000000000001',
  'class_subject_id','d4000000-0000-4000-8000-000000000001','teaching_assignment_id',null,
  'day_of_week',1,'starts_at','21:00','duration_minutes',60,'timezone','Asia/Dubai','repeat_weeks',1,
  'effective_from','2099-01-12','effective_until','2099-01-13','historical',false,'paused',false,'reason','Last week of term');
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000004',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000004',change,'d7000000-0000-4000-8000-000000000017',token) from request;
update request set change=change||'{"kind":"change","day_of_week":0,"reason":"Sunday timetable"}'::jsonb;
select is((select public.preview_schedule_change('d6000000-0000-4000-8000-000000000004',change)->'rows'->0->>'action' from request),'cancel','Moving the weekday beyond the cohort end excludes that occurrence');
select * from finish();
rollback;

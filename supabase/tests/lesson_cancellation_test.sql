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


select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-01-29');
insert into public.subject_schedule_slots(id,class_id,class_subject_id,teaching_assignment_id,day_of_week,starts_at,duration_minutes,timezone,effective_from)
values ('d6000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d5000000-0000-4000-8000-000000000001',extract(dow from date '2099-01-01'),'17:00',60,'Asia/Dubai','2099-01-01');
-- Another subject must not gain any lessons when the cohort extends.
insert into public.subjects(id,name) values ('d3000000-0000-4000-8000-000000000002','Other subject');
insert into public.class_subjects(id,class_id,subject_id) values ('d4000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000002');
insert into public.subject_schedule_slots(id,class_id,class_subject_id,day_of_week,starts_at,duration_minutes,timezone,effective_from)
values ('d6000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000002',extract(dow from date '2099-01-02'),'17:00',60,'Asia/Dubai','2099-01-02');
create temporary table cancellation as select id as lesson_id,gen_random_uuid() as request_id,null::jsonb as preview,null::jsonb as result from public.lessons
where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000001' and occurrence_on='2099-01-08';
update public.billing_accounts set default_lesson_price=100,discounted_lesson_price=80 where student_id='d1000000-0000-4000-8000-000000000003';
insert into public.payments(student_id,amount,currency,description) values ('d1000000-0000-4000-8000-000000000003',720,'USD','Nine lessons');
-- A different future time and a pause govern the replacement, not the cancelled date's plan.
insert into public.schedule_changes(id,slot_id,effective_from,settings,reason)
select gen_random_uuid(),s.id,'2099-02-01',private.schedule_settings(s)||'{"kind":"change","starts_at":"19:00"}'::jsonb,'Later time' from public.subject_schedule_slots s where s.id='d6000000-0000-4000-8000-000000000001';
insert into public.schedule_changes(id,slot_id,effective_from,effective_until,settings,reason)
select gen_random_uuid(),s.id,'2099-02-01','2099-02-06',private.schedule_settings(s)||'{"kind":"change","paused":true}'::jsonb,'Break' from public.subject_schedule_slots s where s.id='d6000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
grant all on cancellation to authenticated;
set local role authenticated;
update cancellation set preview=public.preview_lesson_cancellation(lesson_id,'Teacher unavailable');
select is((select preview->>'new_ends_on' from cancellation),'2099-02-12','Replacement skips the paused week');
select is((select (preview#>>'{replacement,starts_at}')::timestamptz from cancellation),'2099-02-12 15:00Z'::timestamptz,'Replacement respects future local time changes');
update cancellation set result=public.cancel_lesson_with_makeup(lesson_id,'Teacher unavailable',request_id,preview->>'token');
select is((select ends_on from public.classes where id='d2000000-0000-4000-8000-000000000001'),'2099-02-12'::date,'Assigned teacher cancellation extends cohort');
select is((select regular_ends_on from public.classes where id='d2000000-0000-4000-8000-000000000001'),'2099-01-29'::date,'Normal teaching end stays unchanged');
select is((select count(*) from public.lessons where class_subject_id='d4000000-0000-4000-8000-000000000001' and status='scheduled'),5::bigint,'Exactly one replacement preserves subject lesson count');
select is((select count(*) from public.lessons where class_subject_id='d4000000-0000-4000-8000-000000000002'),4::bigint,'Other subjects do not gain lessons');
select is((select public.cancel_lesson_with_makeup(lesson_id,'Teacher unavailable',request_id,preview->>'token')=result from cancellation),true,'Request retries return the same replacement');
select is((select count(*) from public.lessons where makeup_for_lesson_id is not null),1::bigint,'Retries do not duplicate replacements');
update public.classes set ends_on='2099-04-01' where id='d2000000-0000-4000-8000-000000000001';
select is((select ends_on from public.classes where id='d2000000-0000-4000-8000-000000000001'),'2099-02-12'::date,'Teachers cannot change end dates directly');
reset role;
select is((select count(*) from public.payments),1::bigint,'Payment receipts preserved');
select is((select lesson_price from public.student_lesson_charges where student_id='d1000000-0000-4000-8000-000000000003' and lesson_id=(select (result->>'replacement_id')::uuid from cancellation)),80::numeric,'Replacement uses current student billing terms');
select is((select paid_through from public.billing_accounts where student_id='d1000000-0000-4000-8000-000000000003'),'2099-02-12'::date,'Payment credit covers the replacement');
select private.sync_cohort_schedule('d2000000-0000-4000-8000-000000000001');
select is((select count(*) from public.lessons where status='scheduled'),9::bigint,'Regeneration preserves replacement without extra normal lessons');
select ok(not has_function_privilege('anon','public.cancel_lesson_with_makeup(uuid,text,uuid,text)','EXECUTE'),'Anonymous cancellation denied');
select ok(not has_table_privilege('authenticated','private.lesson_cancellation_audit','SELECT'),'Cancellation audit stays private');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
set local role authenticated;
select throws_ok($$select public.preview_lesson_cancellation((result->>'replacement_id')::uuid,'Not authorized') from cancellation$$,'P0001','Only an administrator or the assigned teacher can cancel this lesson','Students cannot cancel lessons');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
-- Cancelling a replacement creates one successor, not an extra original lesson.
update cancellation set lesson_id=(result->>'replacement_id')::uuid,request_id=gen_random_uuid();
update cancellation set preview=public.preview_lesson_cancellation(lesson_id,'Still unavailable');
update cancellation set result=public.cancel_lesson_with_makeup(lesson_id,'Still unavailable',request_id,preview->>'token');
select is((select ends_on from public.classes where id='d2000000-0000-4000-8000-000000000001'),'2099-02-19'::date,'Cancelling replacement extends to the following eligible slot');
select is((select count(*) from public.lessons where status='scheduled'),9::bigint,'Replacement chain maintains total lesson count');
reset role;

-- A stale review cannot cancel a second lesson against a changed cohort end.
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select throws_ok($$select public.cancel_lesson_with_makeup(lesson_id,'Still unavailable',gen_random_uuid(),preview->>'token') from cancellation$$,
  'P0001','Only lessons that have not been cancelled can be cancelled and replaced','A cancelled lesson cannot be cancelled twice under a new request');
update cancellation set lesson_id=(select id from public.lessons where subject_schedule_slot_id='d6000000-0000-4000-8000-000000000001' and occurrence_on='2099-01-15');
update cancellation set preview=public.preview_lesson_cancellation(lesson_id,'Another cancellation');
reset role;
-- Introduce a nearer second weekly series and a conflict on its first date.
insert into public.subject_schedule_slots(id,class_id,class_subject_id,teaching_assignment_id,day_of_week,starts_at,duration_minutes,timezone,effective_from)
values ('d6000000-0000-4000-8000-000000000003','d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d5000000-0000-4000-8000-000000000001',extract(dow from date '2099-02-20'),'18:00',60,'Asia/Dubai','2099-02-20');
set local role authenticated;
select throws_ok($$select public.cancel_lesson_with_makeup(lesson_id,'Another cancellation',gen_random_uuid(),preview->>'token') from cancellation$$,
 'P0001','The schedule changed. Review a fresh preview before saving','Changing weekly frequency invalidates cancellation preview');
select is((select status::text from public.lessons where id=(select lesson_id from cancellation)),'scheduled','Rejected stale preview makes no changes');
update cancellation set preview=public.preview_lesson_cancellation(lesson_id,'Another cancellation');
select is((select preview->>'new_ends_on' from cancellation),'2099-02-20','Next slot can come from a newly added second weekly series');
reset role;
insert into public.lessons(class_id,class_subject_id,title,starts_at,duration_minutes)
values('d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000002','Conflicting lesson','2099-02-20 14:00Z',60);
set local role authenticated;
update cancellation set preview=public.preview_lesson_cancellation(lesson_id,'Another cancellation');
select is((select preview->>'new_ends_on' from cancellation),'2099-02-26','Overlapping cohort lesson skips the occupied slot');
reset role;
update public.teaching_assignments set ends_on='2099-02-19' where id='d5000000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$select public.preview_lesson_cancellation(lesson_id,'No teacher') from cancellation$$,
 'P0001','No eligible replacement within three years. Ask an administrator to extend the teaching plan or teacher assignment','An ended teacher assignment cannot be silently extended');
reset role;
update public.teaching_assignments set ends_on=null where id='d5000000-0000-4000-8000-000000000001';
-- Administrator's existing single-lesson editor delegates to the exact same operation.
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
create temporary table edit as select private.schedule_settings(s)||jsonb_build_object(
 'kind','exception','effective_from',l.occurrence_on,'effective_until',null,'lesson_id',l.id,
 'new_starts_at',l.starts_at,'reason','Admin cancellation','historical',false,'paused',true) as change,
 null::jsonb as preview,gen_random_uuid() as request_id from public.lessons l join public.subject_schedule_slots s on s.id=l.subject_schedule_slot_id
 where l.id=(select lesson_id from cancellation);
grant all on edit to authenticated;
set local role authenticated;
update edit set preview=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change);
select ok((select preview ? 'makeup' from edit),'Existing editor previews the replacement and extension');
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,request_id,preview->>'token') from edit;
select is((select status::text from public.lessons where id=(select lesson_id from cancellation)),'cancelled','Existing editor applies automatic cancellation');
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,request_id,preview->>'token') from edit;
select is((select count(*) from public.lessons where makeup_for_lesson_id=(select lesson_id from cancellation)),1::bigint,'Existing editor save retries stay idempotent');
-- Restore the source: its unused replacement must be cancelled, with both records retained.
update edit set change=change||'{"paused":false,"reason":"Restore original"}'::jsonb,request_id=gen_random_uuid();
update edit set preview=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change);
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,request_id,preview->>'token') from edit;
select is((select status::text from public.lessons where id=(select lesson_id from cancellation)),'scheduled','Original can be restored');
select is((select status::text from public.lessons where makeup_for_lesson_id=(select lesson_id from cancellation)),'cancelled','Restoring source retires unused replacement');
-- A fresh cancellation after restoration works without overwriting the old replacement record.
update cancellation set preview=public.preview_lesson_cancellation(lesson_id,'Cancel again'),request_id=gen_random_uuid();
update cancellation set result=public.cancel_lesson_with_makeup(lesson_id,'Cancel again',request_id,preview->>'token');
select is((select count(*) from public.lessons where makeup_for_lesson_id=(select lesson_id from cancellation) and status='scheduled'),1::bigint,'Restored lesson can be cancelled again with exactly one active replacement');
reset role;

-- Used replacements cannot be removed by restoring the cancelled source.
update public.lessons set status='completed' where id=(select (result->>'replacement_id')::uuid from cancellation);
set local role authenticated;
update edit set request_id=gen_random_uuid();
update edit set preview=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change);
select throws_ok($$select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,request_id,preview->>'token') from edit$$,
 'P0001','A replacement has already been used. Review it before restoring the original lesson','Completed replacement blocks restoration');
select is((select status::text from public.lessons where id=(select lesson_id from cancellation)),'cancelled','Failed restoration retains source cancellation');
reset role;
-- A teacher of the same subject still cannot cancel another teacher's lesson.
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('d1000000-0000-4000-8000-000000000005','second-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Other teacher"}');
insert into public.class_teachers(class_id,teacher_id) values ('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000005');
insert into public.teaching_assignments(class_subject_id,teacher_id) values ('d4000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000005');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000005',true);
set local role authenticated;
select throws_ok($$select public.preview_lesson_cancellation((select id from public.lessons where occurrence_on='2099-01-22' and subject_schedule_slot_id='d6000000-0000-4000-8000-000000000001'),'Other teacher')$$,
 'P0001','Only an administrator or the assigned teacher can cancel this lesson','Subject access alone does not grant cancellation of another teacher lesson');
reset role;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
-- Saving unchanged dates must preserve the normal teaching bound.
set local role authenticated;
select public.set_cohort_dates(id,starts_on,ends_on) from public.classes where id='d2000000-0000-4000-8000-000000000001';
select is((select regular_ends_on from public.classes where id='d2000000-0000-4000-8000-000000000001'),'2099-01-29'::date,'Saving unchanged dates retains regular teaching end');
reset role;
-- Historical scheduled and completed lessons use the same reviewed transaction.
insert into public.lessons(id,class_id,class_subject_id,subject_schedule_slot_id,occurrence_on,
  teaching_assignment_id,title,starts_at,duration_minutes,status,schedule_override)
values
 ('d7000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d6000000-0000-4000-8000-000000000001','2020-01-08','d5000000-0000-4000-8000-000000000001','Past scheduled lesson','2020-01-08 13:00Z',60,'scheduled',true),
 ('d7000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000001','d4000000-0000-4000-8000-000000000001','d6000000-0000-4000-8000-000000000001','2020-01-15','d5000000-0000-4000-8000-000000000001','Past completed lesson','2020-01-15 13:00Z',60,'completed',true);
insert into public.attendance(lesson_id,student_id,status,marked_by)
values ('d7000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000003','present','d1000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
set local role authenticated;
update cancellation set lesson_id='d7000000-0000-4000-8000-000000000001',request_id=gen_random_uuid();
update cancellation set preview=public.preview_lesson_cancellation(lesson_id,'Past lesson did not take place');
update cancellation set result=public.cancel_lesson_with_makeup(lesson_id,'Past lesson did not take place',request_id,preview->>'token');
select is((select status::text from public.lessons where id=(select lesson_id from cancellation)),'cancelled','Assigned teacher can cancel a past scheduled lesson');
select ok((select starts_at>now() from public.lessons where id=(select (result->>'replacement_id')::uuid from cancellation)),'Past cancellation creates a future replacement');
update cancellation set lesson_id='d7000000-0000-4000-8000-000000000002',request_id=gen_random_uuid();
update cancellation set preview=public.preview_lesson_cancellation(lesson_id,'Correct completed register');
update cancellation set result=public.cancel_lesson_with_makeup(lesson_id,'Correct completed register',request_id,preview->>'token');
select is((select status::text from public.lessons where id=(select lesson_id from cancellation)),'cancelled','Assigned teacher can cancel a past completed lesson');
select is((select status::text from public.attendance where lesson_id=(select lesson_id from cancellation)),'present','Cancellation preserves original attendance history');
select is((select count(*) from public.attendance where lesson_id=(select (result->>'replacement_id')::uuid from cancellation)),0::bigint,'Replacement starts with an empty attendance register');
select is((select public.cancel_lesson_with_makeup(lesson_id,'Correct completed register',request_id,preview->>'token')=result from cancellation),true,'Past cancellation retries stay idempotent');
reset role;
select is((select count(*) from public.payments),1::bigint,'Past cancellations preserve payment receipts');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
-- Open-ended cohorts can replace lessons without assigning a cohort ending date.
update public.classes set ends_on=null,regular_ends_on=null where id='d2000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
set local role authenticated;
update cancellation set lesson_id=(select id from public.lessons where occurrence_on='2099-01-22' and subject_schedule_slot_id='d6000000-0000-4000-8000-000000000001'),request_id=gen_random_uuid();
update cancellation set preview=public.preview_lesson_cancellation(lesson_id,'Open ended');
select ok((select preview->>'new_ends_on' is null from cancellation),'Open-ended preview does not propose an ending date');
select ok((select (preview#>>'{replacement,starts_at}')::timestamptz>now() from cancellation),'Open-ended preview finds a future replacement');
update cancellation set result=public.cancel_lesson_with_makeup(lesson_id,'Open ended',request_id,preview->>'token');
select is((select status::text from public.lessons where id=(select lesson_id from cancellation)),'cancelled','Teacher can cancel a lesson in an open-ended cohort');
select is((select ends_on from public.classes where id='d2000000-0000-4000-8000-000000000001'),null::date,'Cancellation leaves cohort open-ended');
select is((select regular_ends_on from public.classes where id='d2000000-0000-4000-8000-000000000001'),null::date,'Cancellation leaves regular teaching open-ended');
select is((select count(*) from public.lessons where makeup_for_lesson_id=(select lesson_id from cancellation) and status='scheduled'),1::bigint,'Open-ended cancellation adds exactly one replacement');
select is((select public.cancel_lesson_with_makeup(lesson_id,'Open ended',request_id,preview->>'token')=result from cancellation),true,'Open-ended retries return the same replacement');
reset role;
select private.sync_cohort_schedule('d2000000-0000-4000-8000-000000000001');
select is((select count(*) from public.lessons where subject_schedule_slot_id=(select (result#>>'{replacement,slot_id}')::uuid from cancellation) and occurrence_on=(select (result#>>'{replacement,occurrence_on}')::date from cancellation) and status='scheduled'),1::bigint,'Schedule refresh retains one replacement occurrence');
select finish();
rollback;

begin;
select no_plan();
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
('fc000000-0000-4000-8000-000000000001','setup-admin@example.invalid','{"role":"admin"}','{}'),
('fc000000-0000-4000-8000-000000000002','setup-teacher@example.invalid','{"role":"teacher"}','{}'),
('fc000000-0000-4000-8000-000000000003','setup-other-admin@example.invalid','{"role":"admin"}','{}'),
('fc000000-0000-4000-8000-000000000004','setup-student@example.invalid','{"role":"student"}','{}');
update public.profiles set status='active' where id::text like 'fc000000-%';
select ok((select relrowsecurity from pg_class where oid='public.cohort_setup_drafts'::regclass),'draft RLS enabled');
select ok(not has_table_privilege('anon','public.cohort_setup_drafts','select'),'anonymous users cannot read drafts');
select ok(not has_function_privilege('anon','public.save_cohort_setup_draft(uuid,uuid,jsonb,integer,bigint)','execute'),'anonymous users cannot call save');
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is(public.save_cohort_setup_draft('fc000000-0000-4000-8000-000000000001','fc100000-0000-4000-8000-000000000001',
'{"schemaVersion":1,"draft":{"id":"fc100000-0000-4000-8000-000000000001","name":"Partial","amount":"","students":[]}}',0,0),1::bigint,'admin can save incomplete setup');
select is(public.save_cohort_setup_draft('fc000000-0000-4000-8000-000000000001','fc100000-0000-4000-8000-000000000001',
'{"schemaVersion":1,"draft":{"id":"fc100000-0000-4000-8000-000000000001","name":"Partial","amount":"100","students":[]}}',3,1),2::bigint,'step updates increment version');
select is((select step from public.cohort_setup_drafts),3,'recover exact saved step');
select is((select payload->'draft'->>'amount' from public.cohort_setup_drafts),'100','recover latest payments');
select throws_ok($$select public.save_cohort_setup_draft('fc000000-0000-4000-8000-000000000001','fc100000-0000-4000-8000-000000000001','{"schemaVersion":1,"draft":{"id":"fc100000-0000-4000-8000-000000000001"}}',0,1)$$,
'P0001','This setup changed in another session. Reopen cohort setup to recover the latest draft.','stale tab cannot overwrite newer data');
select throws_ok($$update public.cohort_setup_drafts set owner_id='fc000000-0000-4000-8000-000000000003'$$,
'P0001','Draft ownership cannot be changed','cannot reassign draft ownership');
select throws_ok($$select public.save_cohort_setup_draft('fc000000-0000-4000-8000-000000000003','fc100000-0000-4000-8000-000000000002','{}',0,0)$$,
'P0001','Sign in to the account that started this setup.','old session cannot save to a new account');
reset role;
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000003',true);
set local role authenticated;
select is((select count(*) from public.cohort_setup_drafts),0::bigint,'other admins cannot see setup drafts');
update public.cohort_setup_drafts set step=1;
delete from public.cohort_setup_drafts;
select throws_ok($$select public.save_cohort_setup_draft('fc000000-0000-4000-8000-000000000003','fc100000-0000-4000-8000-000000000001','{"schemaVersion":1,"draft":{"id":"fc100000-0000-4000-8000-000000000001"}}',0,2)$$,
'P0001','This setup changed in another session. Reopen cohort setup to recover the latest draft.','other admin cannot write owner draft');
reset role;
select is((select version from public.cohort_setup_drafts),2::bigint,'foreign update and delete leave owner draft intact');
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select is((select count(*) from public.cohort_setup_drafts),0::bigint,'teachers cannot see admin drafts');
select is(public.save_cohort_setup_draft('fc000000-0000-4000-8000-000000000002','fc100000-0000-4000-8000-000000000002',
'{"schemaVersion":1,"draft":{"id":"fc100000-0000-4000-8000-000000000002","name":"Teacher partial"}}',1,0),1::bigint,'teacher can save setup');
select is((select count(*) from public.cohort_setup_drafts),1::bigint,'teacher sees only their own setup');
delete from public.cohort_setup_drafts where id='fc100000-0000-4000-8000-000000000002';
select is((select count(*) from public.cohort_setup_drafts),0::bigint,'owner can discard setup');
reset role;
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000004',true);
set local role authenticated;
select is((select count(*) from public.cohort_setup_drafts),0::bigint,'students cannot read other accounts drafts');
select throws_ok($$select public.save_cohort_setup_draft('fc000000-0000-4000-8000-000000000004','fc100000-0000-4000-8000-000000000004','{"schemaVersion":1,"draft":{"id":"fc100000-0000-4000-8000-000000000004"}}',0,0)$$,
'42501','new row violates row-level security policy for table "cohort_setup_drafts"','students cannot create drafts');
reset role;
savepoint failed_completion;
insert into private.course_platform_records(kind,id,data) values('courses','fc100000-0000-4000-8000-000000000001','{"id":"fc100000-0000-4000-8000-000000000001"}');
select is((select count(*) from public.cohort_setup_drafts),0::bigint,'completion clears draft in transaction');
rollback to failed_completion;
select is((select count(*) from public.cohort_setup_drafts),1::bigint,'failed cohort transaction retains draft');
insert into private.course_platform_records(kind,id,data) values('courses','fc100000-0000-4000-8000-000000000001','{"id":"fc100000-0000-4000-8000-000000000001"}');
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select throws_ok($$select public.save_cohort_setup_draft('fc000000-0000-4000-8000-000000000001','fc100000-0000-4000-8000-000000000001','{"schemaVersion":1,"draft":{"id":"fc100000-0000-4000-8000-000000000001"}}',4,0)$$,
'P0001','This cohort has already been created. Return to cohorts to open it.','late autosave cannot resurrect completed setup');
reset role;
select finish();
rollback;

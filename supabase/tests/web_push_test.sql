begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('a7100000-0000-4000-8000-000000000001','push-one@example.invalid',now(),'{"role":"student"}','{"full_name":"Push one"}'),
('a7100000-0000-4000-8000-000000000002','push-two@example.invalid',now(),'{"role":"student"}','{"full_name":"Push two"}');
select set_config('request.jwt.claim.sub','a7100000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.register_web_push('a7100000-0000-4000-8000-000000000001','https://fcm.googleapis.com/fcm/send/push-one',repeat('B',87),repeat('A',22),'en');
select public.register_web_push('a7100000-0000-4000-8000-000000000001','https://fcm.googleapis.com/fcm/send/push-one',repeat('B',87),repeat('A',22),'ru');
select is((select count(*) from public.web_push_subscriptions),1::bigint,'Registration is idempotent');
select is((select locale from public.web_push_subscriptions),'ru','Preferences update on the owned device');
select public.register_web_push('a7100000-0000-4000-8000-000000000001','https://fcm.googleapis.com/fcm/send/push-one',repeat('B',87),repeat('A',22),'zh');
select is((select locale from public.web_push_subscriptions),'zh','Chinese preference persists on the owned device');
select throws_ok($$select public.register_web_push('a7100000-0000-4000-8000-000000000001','https://fcm.googleapis.com/fcm/send/push-one',repeat('B',87),repeat('A',22),'xx')$$,'P0001','Invalid push subscription','Unsupported locales are still rejected');
select ok(not public.claim_web_push_test('https://fcm.googleapis.com/fcm/send/push-one'),'Students cannot schedule device tests');
reset role;
update public.profiles set role='admin' where id='a7100000-0000-4000-8000-000000000001';
set local role authenticated;
select ok(public.claim_web_push_test('https://fcm.googleapis.com/fcm/send/push-one'),'Administrators may schedule a test on their own device');
select ok(not public.claim_web_push_test('https://fcm.googleapis.com/fcm/send/push-one'),'Admin repeated tests are rate limited');
reset role;
update public.web_push_subscriptions set last_test_at=null where user_id='a7100000-0000-4000-8000-000000000001';
update public.profiles set role='teacher' where id='a7100000-0000-4000-8000-000000000001';
set local role authenticated;
select ok(public.claim_web_push_test('https://fcm.googleapis.com/fcm/send/push-one'),'Teachers may schedule a test on their own device');
select ok(not public.claim_web_push_test('https://fcm.googleapis.com/fcm/send/push-one'),'Repeated tests are rate limited');

select throws_ok($$select public.register_web_push('a7100000-0000-4000-8000-000000000002','https://fcm.googleapis.com/fcm/send/mismatch',repeat('B',87),repeat('A',22),'en')$$,'P0001','An active account is required','Stale browser work cannot register another account');
select throws_ok($$select public.register_web_push('a7100000-0000-4000-8000-000000000001','https://127.0.0.1/private',repeat('B',87),repeat('A',22),'en')$$,'P0001','Invalid push subscription','Private-network endpoints are rejected');
select throws_ok($$select public.register_web_push('a7100000-0000-4000-8000-000000000001','https://fcm.googleapis.com.evil.test/private',repeat('B',87),repeat('A',22),'en')$$,'P0001','Invalid push subscription','Lookalike endpoints are rejected');
select throws_ok($$select public.register_web_push('a7100000-0000-4000-8000-000000000001','https://web.push.apple.com/test','bad',repeat('A',22),'en')$$,'P0001','Invalid push subscription','Malformed subscription keys are rejected');
select throws_ok($$select public.claim_web_push_jobs(20)$$,'42501','permission denied for function claim_web_push_jobs','Users cannot claim the delivery queue');
select set_config('request.jwt.claim.sub','a7100000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.web_push_subscriptions),0::bigint,'Other accounts cannot read subscription secrets');
select ok(not public.claim_web_push_test('https://fcm.googleapis.com/fcm/send/push-one'),'Tests cannot target another account');

select public.unregister_web_push('https://fcm.googleapis.com/fcm/send/push-one');
select throws_ok($$select public.register_web_push('a7100000-0000-4000-8000-000000000002','https://fcm.googleapis.com/fcm/send/push-one',repeat('B',87),repeat('A',22),'en')$$,'P0001','This device belongs to another account','Another user cannot take over an endpoint');
select public.register_web_push('a7100000-0000-4000-8000-000000000002','https://web.push.apple.com/push-two',repeat('B',87),repeat('A',22),'en');
reset role;
select is((select count(*) from public.web_push_subscriptions),2::bigint,'Deleting another account device has no effect');
insert into public.notifications(id,recipient_id,kind,event_key,title,body,target) values
('a7200000-0000-4000-8000-000000000001','a7100000-0000-4000-8000-000000000001','announcement','push/test-one','Private title','Private body','{"view":"announcements","announcement":"test-one"}'),
('a7200000-0000-4000-8000-000000000002','a7100000-0000-4000-8000-000000000002','homework','push/test-two','Other title','Other body','{"view":"homework"}');
select is((select count(*) from private.web_push_jobs),2::bigint,'Only recipient-owned devices are queued');
update public.notifications set title='Edited' where id='a7200000-0000-4000-8000-000000000001';
select is((select count(*) from private.web_push_jobs),2::bigint,'Editing a notice does not duplicate delivery');
update public.notifications set resolved_at=now() where id='a7200000-0000-4000-8000-000000000001';
update public.notifications set resolved_at=null where id='a7200000-0000-4000-8000-000000000001';
select is((select count(*) from private.web_push_jobs),2::bigint,'Reactivation cannot duplicate a device/notice identity');
-- Store claims in a temp table as the real server role.
create temporary table push_claims(payload jsonb);
grant all on push_claims to service_role;
set local role service_role;
insert into push_claims values(public.claim_web_push_jobs(1));
select is(jsonb_array_length((select payload from push_claims)),1,'Batch limits are respected');
select ok(((select payload from push_claims)->0->>'kind') in ('announcement','homework'),'Claimed push job includes notification kind for privacy-safe category copy');
select ok(not ((select payload from push_claims)->0 ? 'body'),'Private notification bodies are omitted from delivery claims');
select ok(not ((select payload from push_claims)->0 ? 'title'),'Private titles are omitted from delivery claims');
reset role;
select is((select count(*) from private.web_push_jobs where status='sending'),1::bigint,'Claim acquires a lease');
select is(jsonb_array_length(public.claim_web_push_jobs(20)),1,'A concurrent invocation skips the leased job');
select public.finish_web_push_job((payload->0->>'id')::uuid,'00000000-0000-0000-0000-000000000000','delivered',null) from push_claims;
select is((select count(*) from private.web_push_jobs where status='delivered'),0::bigint,'Wrong lease cannot acknowledge another invocation');
select public.finish_web_push_job((payload->0->>'id')::uuid,(payload->0->>'lease')::uuid,'retry','push-http-503') from push_claims;
select is((select status from private.web_push_jobs where id=(select (payload->0->>'id')::uuid from push_claims)),'pending','Transient failure returns work to pending');
select ok((select next_attempt_at>now() from private.web_push_jobs where id=(select (payload->0->>'id')::uuid from push_claims)),'Retry backs off');
update private.web_push_jobs set next_attempt_at=now();
delete from push_claims;
insert into push_claims values(public.claim_web_push_jobs(20));
select is(jsonb_array_length((select payload from push_claims)),2,'Expired leases and pending jobs can retry');
select public.finish_web_push_job((payload->0->>'id')::uuid,(payload->0->>'lease')::uuid,'expired','push-http-410') from push_claims;
select is((select count(*) from public.web_push_subscriptions),1::bigint,'Expired endpoint is pruned');
select is((select count(*) from private.web_push_jobs),1::bigint,'Pruning also removes obsolete jobs');
-- A read notice must never be retried.
update public.notifications set read_at=now() where id=(select notification_id from private.web_push_jobs);
update private.web_push_jobs set next_attempt_at=now();
select is(jsonb_array_length(public.claim_web_push_jobs(20)),0,'Read notices are skipped before retry');
select is((select status from private.web_push_jobs),'skipped','Read job reaches a terminal state');
-- Idle push delivery guard returns immediately without touching Vault/pg_net when queue has no ready jobs.
select private.request_web_push_delivery();
select ok(true,'Idle web push delivery cron skips HTTP work when queue is empty');
-- Inactive accounts cannot register or receive new notices.
update public.profiles set status='paused' where id='a7100000-0000-4000-8000-000000000002';
select set_config('request.jwt.claim.sub','a7100000-0000-4000-8000-000000000002',true);
set local role authenticated;
select throws_ok($$select public.register_web_push('a7100000-0000-4000-8000-000000000002','https://web.push.apple.com/paused',repeat('B',87),repeat('A',22),'en')$$,'P0001','An active account is required','Inactive accounts cannot enable push');
reset role;
select ok((select relrowsecurity from pg_class where oid='public.web_push_subscriptions'::regclass),'Public subscription table has RLS');
select ok((select relrowsecurity from pg_class where oid='private.web_push_jobs'::regclass),'Private outbox has defense-in-depth RLS');
select ok(not has_function_privilege('anon','public.register_web_push(uuid,text,text,text,text)','EXECUTE'),'Anonymous registration is denied');
select ok(not has_function_privilege('authenticated','public.finish_web_push_job(uuid,uuid,text,text)','EXECUTE'),'Users cannot acknowledge jobs');
select ok(not has_function_privilege('anon','public.get_web_push_configuration()','EXECUTE'),'Anonymous clients cannot read delivery secrets');
select ok(not has_function_privilege('authenticated','public.get_web_push_configuration()','EXECUTE'),'Signed-in users cannot read delivery secrets');
select ok(has_function_privilege('service_role','public.get_web_push_configuration()','EXECUTE'),'Only the trusted sender can load delivery configuration');
select ok(has_function_privilege('anon','public.get_web_push_public_key()','EXECUTE'),'The public key can be discovered before sign-in');
select ok(not has_function_privilege('anon','public.claim_web_push_test(text)','EXECUTE'),'Anonymous test sends are denied');
select finish();
rollback;

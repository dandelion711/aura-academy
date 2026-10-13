begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('bb120000-0000-4000-8000-000000000001','pwa-one@example.invalid',now(),'{"role":"student"}','{"full_name":"PWA One"}'),
('bb120000-0000-4000-8000-000000000002','pwa-two@example.invalid',now(),'{"role":"teacher"}','{"full_name":"PWA Two"}');
insert into auth.sessions(id,user_id,not_after) values
('bb120000-0000-4000-8000-000000000011','bb120000-0000-4000-8000-000000000001',null),
('bb120000-0000-4000-8000-000000000012','bb120000-0000-4000-8000-000000000002',null),
('bb120000-0000-4000-8000-000000000013','bb120000-0000-4000-8000-000000000001',null),
('bb120000-0000-4000-8000-000000000014','bb120000-0000-4000-8000-000000000001',null);

select ok(not has_table_privilege('anon','private.pwa_session_handoffs','SELECT'),'anonymous clients cannot read installation credentials');
select ok(not has_table_privilege('authenticated','private.pwa_session_handoffs','SELECT'),'authenticated clients cannot read receipts');
select ok(not has_function_privilege('anon','public.manage_pwa_handoff(text,text,uuid,uuid,text,uuid,text,uuid)','EXECUTE'),'anonymous clients cannot bypass handoff authentication');
select ok(not has_function_privilege('authenticated','public.manage_pwa_handoff(text,text,uuid,uuid,text,uuid,text,uuid)','EXECUTE'),'signed-in clients cannot impersonate another source session');
select ok(not has_function_privilege('authenticated','private.pwa_session_live(uuid,uuid)','EXECUTE'),'private session checks are backend-only');

set local role service_role;
select is(public.manage_pwa_handoff('issue',repeat('a',64),'bb120000-0000-4000-8000-000000000002','bb120000-0000-4000-8000-000000000011')->>'state','unavailable','a source session cannot authorize another account');
select is(public.manage_pwa_handoff('issue',repeat('a',64),'bb120000-0000-4000-8000-000000000001','bb120000-0000-4000-8000-000000000011')->>'state','ready','a valid session prepares installation');
select is((select expires_at-created_at from private.pwa_session_handoffs where token_hash=repeat('a',64)),interval '24 hours','installation credentials have a bounded lifetime');
select is(public.manage_pwa_handoff('status',repeat('a',64),'bb120000-0000-4000-8000-000000000001','bb120000-0000-4000-8000-000000000011')->>'state','ready','preparation is non-consuming');
select is(public.manage_pwa_handoff('claim',repeat('a',64),p_retry_hash=>repeat('1',64))->>'user_id','bb120000-0000-4000-8000-000000000001','redemption returns only its bound account');
select is(public.manage_pwa_handoff('claim',repeat('a',64),p_retry_hash=>repeat('1',64))->>'state','pending','concurrent retry cannot mint a second session');
select is(public.manage_pwa_handoff('claim',repeat('a',64),p_retry_hash=>repeat('2',64))->>'state','used','a different installation cannot steal the claim');
select is(public.manage_pwa_handoff('complete',repeat('a',64),p_retry_hash=>repeat('1',64),p_claim=>null,p_receipt=>'encrypted',p_target=>'bb120000-0000-4000-8000-000000000013')->>'state','invalid','null claims cannot complete');
select is(public.manage_pwa_handoff('complete',repeat('a',64),p_retry_hash=>repeat('1',64),p_claim=>(select claim_id from private.pwa_session_handoffs where token_hash=repeat('a',64)),p_receipt=>'encrypted',p_target=>'bb120000-0000-4000-8000-000000000011')->>'state','invalid','browser session tokens are never accepted as the new app session');
select is(public.manage_pwa_handoff('complete',repeat('a',64),p_retry_hash=>repeat('1',64),p_claim=>(select claim_id from private.pwa_session_handoffs where token_hash=repeat('a',64)),p_receipt=>'encrypted',p_target=>'bb120000-0000-4000-8000-000000000012')->>'state','invalid','target session must belong to the same user');
select is(public.manage_pwa_handoff('complete',repeat('a',64),p_retry_hash=>repeat('1',64),p_claim=>(select claim_id from private.pwa_session_handoffs where token_hash=repeat('a',64)),p_receipt=>'encrypted',p_target=>'bb120000-0000-4000-8000-000000000013')->>'state','complete','an independent same-account session completes the claim');
select is(public.manage_pwa_handoff('claim',repeat('a',64),p_retry_hash=>repeat('1',64))->>'receipt','encrypted','lost response retries recover the same receipt');
select is(public.manage_pwa_handoff('claim',repeat('a',64),p_retry_hash=>repeat('2',64))->>'state','used','copied cookies cannot replay another client receipt');
select is(public.manage_pwa_handoff('issue',repeat('b',64),'bb120000-0000-4000-8000-000000000001','bb120000-0000-4000-8000-000000000014')->>'state','ready','another browser session can prepare its own installation');
select public.manage_pwa_handoff('revoke',p_user=>'bb120000-0000-4000-8000-000000000001',p_source=>'bb120000-0000-4000-8000-000000000014');
select is(public.manage_pwa_handoff('claim',repeat('b',64),p_retry_hash=>repeat('2',64))->>'state','unavailable','source logout invalidates a cookie copied into a separate store');
select is(public.manage_pwa_handoff('claim',repeat('a',64),p_retry_hash=>repeat('1',64))->>'state','complete','local logout on another source does not invalidate this installation');
select public.manage_pwa_handoff('issue',repeat('f',64),'bb120000-0000-4000-8000-000000000001','bb120000-0000-4000-8000-000000000014');
select public.manage_pwa_handoff('revoke',repeat('f',64),'bb120000-0000-4000-8000-000000000002','bb120000-0000-4000-8000-000000000012');
select is(public.manage_pwa_handoff('status',repeat('f',64),'bb120000-0000-4000-8000-000000000001','bb120000-0000-4000-8000-000000000014')->>'state','ready','a different account cannot revoke the cookie owner');
select public.manage_pwa_handoff('revoke',repeat('f',64),'bb120000-0000-4000-8000-000000000001','bb120000-0000-4000-8000-000000000013');
select is(public.manage_pwa_handoff('claim',repeat('f',64),p_retry_hash=>repeat('6',64))->>'state','unavailable','logout also revokes its cookie after credential verification creates a new source session');
update private.pwa_session_handoffs set completed_at=now()-interval '16 minutes' where token_hash=repeat('a',64);
select is(public.manage_pwa_handoff('claim',repeat('a',64),p_retry_hash=>repeat('1',64))->>'state','used','receipt replay window is bounded');

select public.manage_pwa_handoff('issue',repeat('c',64),'bb120000-0000-4000-8000-000000000001','bb120000-0000-4000-8000-000000000014');
select public.manage_pwa_handoff('claim',repeat('c',64),p_retry_hash=>repeat('3',64));
select public.manage_pwa_handoff('release',repeat('c',64),p_retry_hash=>repeat('3',64),p_claim=>(select claim_id from private.pwa_session_handoffs where token_hash=repeat('c',64)));
select is(public.manage_pwa_handoff('claim',repeat('c',64),p_retry_hash=>repeat('3',64))->>'state','claimed','the original client can retry a failed mint');
select public.manage_pwa_handoff('release',repeat('c',64),p_retry_hash=>repeat('3',64),p_claim=>(select claim_id from private.pwa_session_handoffs where token_hash=repeat('c',64)));
select public.manage_pwa_handoff('claim',repeat('c',64),p_retry_hash=>repeat('3',64));
select public.manage_pwa_handoff('release',repeat('c',64),p_retry_hash=>repeat('3',64),p_claim=>(select claim_id from private.pwa_session_handoffs where token_hash=repeat('c',64)));
select is(public.manage_pwa_handoff('claim',repeat('c',64),p_retry_hash=>repeat('3',64))->>'state','unavailable','failed mint attempts are bounded');
select public.manage_pwa_handoff('issue',repeat('d',64),'bb120000-0000-4000-8000-000000000001','bb120000-0000-4000-8000-000000000014');
update private.pwa_session_handoffs set expires_at=now()-interval '1 second' where token_hash=repeat('d',64);
select is(public.manage_pwa_handoff('claim',repeat('d',64),p_retry_hash=>repeat('4',64))->>'state','unavailable','expired cookies cannot authenticate');
select public.manage_pwa_handoff('issue',repeat('e',64),'bb120000-0000-4000-8000-000000000001','bb120000-0000-4000-8000-000000000014');
reset role;
update public.profiles set status='paused' where id='bb120000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.manage_pwa_handoff('claim',repeat('e',64),p_retry_hash=>repeat('5',64))->>'state','unavailable','paused accounts cannot restore access');
reset role;
update public.profiles set status='active' where id='bb120000-0000-4000-8000-000000000001';
delete from auth.sessions where id='bb120000-0000-4000-8000-000000000014';
set local role service_role;
select is(public.manage_pwa_handoff('claim',repeat('e',64),p_retry_hash=>repeat('5',64))->>'state','unavailable','server-revoked sessions invalidate copied installation credentials');
select public.manage_pwa_handoff('invalidate',repeat('e',64));
select ok((select revoked_at is not null from private.pwa_session_handoffs where token_hash=repeat('e',64)),'cookie possession can invalidate only its own grant after source expiry');
select finish();
rollback;

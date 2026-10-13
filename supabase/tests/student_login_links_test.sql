begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('aa110000-0000-4000-8000-000000000001','link-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Link Admin"}'),
('aa110000-0000-4000-8000-000000000002','link-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Link Student"}'),
('aa110000-0000-4000-8000-000000000003','link-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Link Teacher"}'),
('aa110000-0000-4000-8000-000000000004','link-student-two@example.invalid',now(),'{"role":"student"}','{"full_name":"Link Student Two"}'),
('aa110000-0000-4000-8000-000000000005','link-teacher-two@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Link Teacher Two"}');

select ok(not has_table_privilege('anon','private.student_login_links','SELECT'), 'anonymous clients cannot read stored link hashes');
select ok(not has_table_privilege('authenticated','private.student_login_links','SELECT'), 'authenticated clients cannot read stored link hashes');
select ok(not has_function_privilege('anon','public.consume_student_login_link(text)','EXECUTE'), 'anonymous clients cannot bypass the Edge Function');
select ok(not has_function_privilege('authenticated','public.issue_student_login_link(uuid,uuid,text)','EXECUTE'), 'authenticated clients cannot issue links directly');
select ok(not has_function_privilege('authenticated','public.revoke_student_login_link(uuid,uuid)','EXECUTE'), 'authenticated clients cannot revoke links directly');

set local role service_role;
select throws_ok($$select public.issue_student_login_link('aa110000-0000-4000-8000-000000000003','aa110000-0000-4000-8000-000000000002',repeat('a',64))$$,
  '42501','admin_required','unassigned teachers cannot create login links');
select public.record_teacher_created_student('aa110000-0000-4000-8000-000000000003','aa110000-0000-4000-8000-000000000002');
select public.issue_student_login_link('aa110000-0000-4000-8000-000000000003','aa110000-0000-4000-8000-000000000002',repeat('a',64));
select ok(public.revoke_student_login_link('aa110000-0000-4000-8000-000000000003',(select id from private.student_login_links where token_hash=repeat('a',64))),'account creator can revoke their link');
select ok(not public.revoke_student_login_link('aa110000-0000-4000-8000-000000000005',(select id from private.student_login_links where token_hash=repeat('a',64))),'other teachers cannot revoke the link');
reset role;
insert into private.course_platform_records(kind,id,course_id,data) values
  ('courses','link-managed','link-managed','{"id":"link-managed","managerIds":["aa110000-0000-4000-8000-000000000003"]}'),
  ('enrollments','link-enrollment','link-managed','{"id":"link-enrollment","courseId":"link-managed","studentId":"aa110000-0000-4000-8000-000000000004","from":"2026-10-01","until":null}');
set local role service_role;
select public.issue_student_login_link('aa110000-0000-4000-8000-000000000003','aa110000-0000-4000-8000-000000000004',repeat('b',64));
select throws_ok($$select public.issue_student_login_link('aa110000-0000-4000-8000-000000000005','aa110000-0000-4000-8000-000000000004',repeat('c',64))$$,
  '42501','admin_required','unassigned teacher cannot link another student');
select throws_ok($$select public.issue_student_login_link('aa110000-0000-4000-8000-000000000002','aa110000-0000-4000-8000-000000000002',repeat('1',64))$$,
  '42501','admin_required','students cannot create login links');
select throws_ok($$select public.issue_student_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000003',repeat('1',64))$$,
  '22023','student_unavailable','links cannot target teacher accounts');

select throws_ok($$select public.issue_teacher_login_link('aa110000-0000-4000-8000-000000000003','aa110000-0000-4000-8000-000000000005',repeat('d',64))$$,
  '42501','admin_required','teachers cannot issue links for other teachers');
select throws_ok($$select public.issue_teacher_login_link('aa110000-0000-4000-8000-000000000002','aa110000-0000-4000-8000-000000000003',repeat('d',64))$$,
  '42501','admin_required','students cannot issue teacher links');
select throws_ok($$select public.issue_teacher_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000002',repeat('d',64))$$,
  '22023','teacher_unavailable','teacher issuance cannot target a student');
select throws_ok($$select public.issue_teacher_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000001',repeat('d',64))$$,
  '22023','teacher_unavailable','teacher issuance cannot target an admin');
select public.issue_teacher_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000003',repeat('d',64));
select is(public.inspect_student_login_link(repeat('d',64))->>'display_name','Link Teacher','teacher credential shows the bound name');
select is((select expires_at-created_at from private.student_login_links where token_hash=repeat('d',64)),interval '7 days','teacher link lasts seven days');
select public.issue_teacher_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000003',repeat('e',64));
select is(public.consume_student_login_link(repeat('d',64))->>'state','revoked','replacement invalidates previous teacher link');
select is(public.consume_student_login_link(repeat('e',64))->>'student_id','aa110000-0000-4000-8000-000000000003','redemption returns the bound teacher');
select is(public.consume_student_login_link(repeat('e',64))->>'state','used','teacher link cannot be replayed');
select public.issue_teacher_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000003',repeat('f',64));
select ok(not public.revoke_student_login_link('aa110000-0000-4000-8000-000000000003',(select id from private.student_login_links where token_hash=repeat('f',64))),'teacher cannot revoke admin-issued teacher credentials');
select ok(public.revoke_student_login_link('aa110000-0000-4000-8000-000000000001',(select id from private.student_login_links where token_hash=repeat('f',64))),'admin can revoke teacher credential');
select is(public.consume_student_login_link(repeat('f',64))->>'state','revoked','revoked teacher link cannot be redeemed');
select public.issue_teacher_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000003',repeat('9',64));
reset role;
update public.profiles set role='student' where id='aa110000-0000-4000-8000-000000000003';
set local role service_role;
select is(public.consume_student_login_link(repeat('9',64))->>'state','unavailable','teacher credential cannot sign into a changed account role');
reset role;
update public.profiles set role='teacher',status='paused' where id='aa110000-0000-4000-8000-000000000003';
set local role service_role;
select is(public.consume_student_login_link(repeat('9',64))->>'state','unavailable','paused teacher cannot redeem a link');
select throws_ok($$select public.issue_teacher_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000003',repeat('8',64))$$,
  '22023','teacher_unavailable','paused teacher cannot receive a new link');
reset role;
update public.profiles set status='active' where id='aa110000-0000-4000-8000-000000000003';
set local role service_role;
select public.issue_student_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000002',repeat('1',64));
select is((select expires_at-created_at from private.student_login_links where token_hash=repeat('1',64)),interval '7 days','new links last seven days');
select is(public.inspect_student_login_link(repeat('1',64))->>'state','valid','a new token is valid');
select is(public.inspect_student_login_link(repeat('1',64))->>'state','valid','preview checks do not consume tokens');
select ok(not (public.inspect_student_login_link(repeat('1',64)) ? 'student_id'),'previews reveal no account identifier');
select is(public.inspect_student_login_link(repeat('1',64))->>'display_name','Link Student','a valid credential greets its bound student');
select is(public.consume_student_login_link(repeat('1',64))->>'student_id','aa110000-0000-4000-8000-000000000002','the first redemption returns the bound student');
select is(public.consume_student_login_link(repeat('1',64))->>'state','used','a second redemption is rejected as used');
select is(public.inspect_student_login_link(repeat('1',64))->>'state','used','used links have a distinct status');
select ok(not (public.inspect_student_login_link(repeat('1',64)) ? 'display_name'),'used links reveal no greeting');
select is(public.inspect_student_login_link(repeat('0',64))->>'state','invalid','unknown links are invalid');

select public.issue_student_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000002',repeat('2',64));
update private.student_login_links set created_at=now()-interval '8 days',expires_at=now()-interval '1 day' where token_hash=repeat('2',64);
select is(public.inspect_student_login_link(repeat('2',64))->>'state','expired','expired links have a distinct status');
select ok(not (public.inspect_student_login_link(repeat('2',64)) ? 'display_name'),'expired links reveal no greeting');
select is(public.consume_student_login_link(repeat('2',64))->>'state','expired','expired links cannot create sessions');
select public.issue_student_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000002',repeat('3',64));
select public.issue_student_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000002',repeat('4',64));
select is(public.consume_student_login_link(repeat('3',64))->>'state','revoked','creating a replacement invalidates the previous link');
select public.revoke_student_login_link('aa110000-0000-4000-8000-000000000001',(select id from private.student_login_links where token_hash=repeat('4',64)));
select is(public.consume_student_login_link(repeat('4',64))->>'state','revoked','explicitly revoked links cannot be redeemed');
select throws_ok($$select public.revoke_student_login_link('aa110000-0000-4000-8000-000000000002',(select id from private.student_login_links where token_hash=repeat('4',64)))$$,
  '42501','admin_required','students cannot revoke links');

select public.issue_student_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000002',repeat('5',64));
reset role;
update public.profiles set status='paused' where id='aa110000-0000-4000-8000-000000000002';
set local role service_role;
select is(public.consume_student_login_link(repeat('5',64))->>'state','unavailable','deactivated students cannot redeem an existing link');
select throws_ok($$select public.issue_student_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000002',repeat('6',64))$$,
  '22023','student_unavailable','links cannot be issued to inactive students');
reset role;
update public.profiles set status='active' where id='aa110000-0000-4000-8000-000000000002';
update public.profiles set status='paused' where id='aa110000-0000-4000-8000-000000000001';
set local role service_role;
select throws_ok($$select public.issue_student_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000002',repeat('6',64))$$,
  '42501','admin_required','inactive administrators cannot issue links');
reset role;
update public.profiles set status='active' where id='aa110000-0000-4000-8000-000000000001';
set local role service_role;
insert into private.student_login_links(token_hash,student_id,issued_by,created_at,expires_at,consumed_at)
select md5('limit-'||n)||md5('limit-'||n),'aa110000-0000-4000-8000-000000000002','aa110000-0000-4000-8000-000000000001',now(),now()+interval '7 days',now()
from generate_series(1,100) as n;
select throws_ok($$select public.issue_student_login_link('aa110000-0000-4000-8000-000000000001','aa110000-0000-4000-8000-000000000002',repeat('6',64))$$,
  'P0001','issuance_rate_limited','issuance is rate limited per administrator');
reset role;
select ok((select relrowsecurity from pg_class where oid='private.student_login_links'::regclass),'link records have RLS enabled');
select ok(not exists(select 1 from pg_proc where oid in ('public.issue_student_login_link(uuid,uuid,text)'::regprocedure,'public.consume_student_login_link(text)'::regprocedure) and prosecdef),'link operations never use security definer');
select ok(not has_function_privilege('authenticated','public.record_teacher_created_student(uuid,uuid)','EXECUTE'),'browser clients cannot claim account creation');
select ok(not has_function_privilege('anon','public.issue_teacher_login_link(uuid,uuid,text)','EXECUTE'),'anonymous clients cannot issue teacher links');
select ok(not has_function_privilege('authenticated','public.issue_teacher_login_link(uuid,uuid,text)','EXECUTE'),'authenticated clients cannot directly issue teacher links');
select ok(not (select prosecdef from pg_proc where oid='public.issue_teacher_login_link(uuid,uuid,text)'::regprocedure),'teacher issuance uses invoker permissions');
select finish();
rollback;

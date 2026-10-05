begin;
select no_plan();
select is((select count(*) from public.payments),2::bigint,'Upgrade preserves every receipt');
select is((select sum(amount) from public.payments),260::numeric,'Upgrade preserves total money received');
select is((select class_id from public.payments where id='b4000000-0000-4000-8000-000000000001'),null::uuid,'Unassigned receipt keeps its original provenance');
select is((select class_id from public.payments where id='b4000000-0000-4000-8000-000000000002'),'b2000000-0000-4000-8000-000000000002'::uuid,'Single-cohort receipt gets its cohort');
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='b1000000-0000-4000-8000-000000000002'),100::numeric,'Unassigned historical money is allocated once across matching-currency courses');
select ok(not exists(select 1 from private.cohort_billing_upgrade_snapshot s full join public.student_lesson_charges c using(lesson_id,student_id)
 where s.lesson_id is null or c.lesson_id is null or (s.lesson_price,s.currency) is distinct from (c.lesson_price,c.currency)),'Upgrade preserves existing charge identities and prices');
select set_config('request.jwt.claim.sub','b1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
update public.payments set class_id='b2000000-0000-4000-8000-000000000001' where id='b4000000-0000-4000-8000-000000000001';
select is((select sum(amount_paid) from public.student_lesson_coverage where student_id='b1000000-0000-4000-8000-000000000002'),100::numeric,'Assigning the old receipt allocates its credit once');
select is((select count(*) from public.payments),2::bigint,'Assigning a receipt does not fabricate another payment');
reset role;
select finish();
rollback;

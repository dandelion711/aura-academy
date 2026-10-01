select no_plan();
select is((select count(*) from public.monthly_reports where class_id is null),2::bigint,'Original combined report is retained');
select is((select count(*) from public.monthly_reports where class_id is not null),4::bigint,'Upgrade creates a report for each cohort');
select is((select count(*) from original_versions o join public.monthly_report_versions v on v.id=o.id where to_jsonb(o)=to_jsonb(v)),4::bigint,'Original versions and timestamps are byte-for-byte unchanged');
select is((select count(*) from original_notifications o join public.notifications n on n.id=o.id where to_jsonb(o)=to_jsonb(n)),4::bigint,'Existing notifications and deep links are unchanged');
select is((select count(*) from public.notifications),4::bigint,'Upgrade sends no duplicate notifications');
select is((select count(*) from public.cohort_report_versions),8::bigint,'Cohort copies retain both historical revisions');
select is((select count(*) from public.cohort_report_versions where is_latest),4::bigint,'Only one latest version per cohort is used for scores');
select ok((select bool_and((select count(distinct item->>'class_id') from jsonb_array_elements(snapshot->'subjects') item)<=1) from public.cohort_report_versions),'Each copied version contains exactly one cohort');
select public.save_subject_evaluation('f4000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000004',(date_trunc('month',now() at time zone 'Asia/Dubai')-interval '1 month')::date,50,'New cohort-specific revision',true);
select is((select revision from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000004' and class_id='f2000000-0000-4000-8000-000000000002'),3,'Cohort revision numbering continues after migration');
select is((select revision from public.monthly_reports where student_id='f1000000-0000-4000-8000-000000000004' and class_id='f2000000-0000-4000-8000-000000000001'),2,'Other cohort revision does not change');
select is((select count(*) from original_versions o join public.monthly_report_versions v on v.id=o.id where to_jsonb(o)=to_jsonb(v)),4::bigint,'Subsequent edits leave original saved reports untouched');
select throws_ok($$select public.reconcile_monthly_report((select id from public.monthly_reports where class_id is null and student_id='f1000000-0000-4000-8000-000000000004'),array['f4000000-0000-4000-8000-000000000003']::uuid[],'Attempt')$$,'P0001','This combined report is preserved as history. Open the cohort report instead.','Legacy combined reports cannot be edited');
select is((select jsonb_array_length(snapshot->'subjects') from public.cohort_report_versions where student_id='f1000000-0000-4000-8000-000000000005' and class_id='f2000000-0000-4000-8000-000000000002' and is_latest),0,'Migration does not resurrect scores removed from the latest combined report');
select * from finish();

rollback;

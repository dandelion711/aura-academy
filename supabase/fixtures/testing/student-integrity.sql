-- Read-only fingerprints of every other student's records. New evaluation metadata is excluded.
do $$
declare entry record; clause text; snapshot jsonb:='{}'; summary jsonb; target uuid;
begin
 select id into strict target from public.profiles where lower(email)='test.student@aura.academy' and role='student';
 for entry in
  select t.table_schema,t.table_name,string_agg(c.column_name,',' order by c.column_name) as identity_columns
  from information_schema.tables t join information_schema.columns c using(table_schema,table_name)
  where t.table_type='BASE TABLE' and t.table_schema in ('public','private') and c.column_name in ('student_id','recipient_id')
  group by t.table_schema,t.table_name
 loop
  clause:=case when entry.identity_columns like '%student_id%' then 'student_id' else 'recipient_id' end;
  execute format('select jsonb_build_object(''rows'',count(*),''digest'',md5(coalesce(string_agg(record::text,E''\n'' order by record::text),''''))) from (select to_jsonb(t)-''midterm_evaluation_required''-''final_evaluation_required''-''midterm_evaluation_waiver_confirmed'' record from %I.%I t where %I is not null and %I<>$1) q',entry.table_schema,entry.table_name,clause,clause)
   into summary using target;
  snapshot:=snapshot||jsonb_build_object(entry.table_schema||'.'||entry.table_name,summary);
 end loop;
 select jsonb_build_object('rows',count(*),'digest',md5(coalesce(string_agg(to_jsonb(p)::text,E'\n' order by p.id),''))) into summary from public.profiles p where p.role='student' and p.id<>target;
 snapshot:=snapshot||jsonb_build_object('public.profiles',summary);
 perform set_config('aura.test_student_integrity',snapshot::text,true);
end $$;
select current_setting('aura.test_student_integrity')::jsonb as integrity;

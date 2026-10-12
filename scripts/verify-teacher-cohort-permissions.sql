-- Hosted permission verification. Scratch records never reach public projections;
-- the transaction rolls back and no real cohort or account is changed.
begin;
select 1 from private.course_platform_revision for update;
create temporary table teacher_permission_results(action text,passed boolean) on commit drop;
do $$
declare t uuid; a uuid; s uuid; base text:='__teacher_permission_'||gen_random_uuid()::text;
  owned text; teaching text; managed text; fresh text; command jsonb; audit jsonb; d jsonb; item record; ok boolean;
begin
  select id into t from public.profiles where role='teacher' and status='active' order by id limit 1;
  select id into a from public.profiles where role='admin' and status='active' order by id limit 1;
  select id into s from public.profiles where role='student' and status='active' order by id limit 1;
  if t is null or a is null or s is null then raise exception 'Active teacher, admin, and student profiles are needed for verification'; end if;
  owned:=base||'/owned'; teaching:=base||'/teaching'; managed:=base||'/managed'; fresh:=base||'/fresh';
  insert into private.course_platform_records(kind,id,course_id,data) values
    ('courses',owned,owned,jsonb_build_object('id',owned,'createdBy',t,'managerIds',jsonb_build_array(t),'status','draft','timezone','UTC')),
    ('courses',teaching,teaching,jsonb_build_object('id',teaching,'createdBy',a,'managerIds','[]'::jsonb,'status','active','timezone','UTC')),
    ('courses',managed,managed,jsonb_build_object('id',managed,'createdBy',a,'managerIds',jsonb_build_array(t),'status','active','timezone','UTC')),
    ('plans',base||'/plan',teaching,jsonb_build_object('id',base||'/plan','courseId',teaching,'series',base||'/series','subjectId','subject','teachers',jsonb_build_array(t),'from',current_date::text,'until',null,'temporary',false,'paused',false,'resourceId',null)),
    ('sessions',base||'/lesson',teaching,jsonb_build_object('id',base||'/lesson','courseId',teaching,'teachers',jsonb_build_array(t),'status','planned','startsAt',now()+interval '7 days')),
    ('enrollments',base||'/enrollment',owned,jsonb_build_object('id',base||'/enrollment','courseId',owned,'studentId',s,'from',current_date::text,'until',null,'pauses','[]'::jsonb));
  audit:=jsonb_build_array(
    jsonb_build_object('id',base||'/create','actor',t,'command',jsonb_build_object('id',base||'/create','type','course.create','data',jsonb_build_object('id',fresh))),
    jsonb_build_object('id',base||'/enroll-new','actor',t,'command',jsonb_build_object('id',base||'/enroll-new','type','enrollment.set','courseId',fresh,'data',jsonb_build_object('studentId',s))));
  for item in select * from (values
    ('course.create',null::text,jsonb_build_object('id',fresh,'dueDays',7,'payExcusedStudents',true),'[]'::jsonb,true),
    ('course.edit',owned,jsonb_build_object('name','Renamed','level','B2','color','#74a9d8'),'[]'::jsonb,true),
    ('course.status',owned,'{"status":"active"}'::jsonb,'[]'::jsonb,true),
    ('plan.set',owned,jsonb_build_object('series',base||'/new-series','subjectId','subject','from',current_date::text,'days',jsonb_build_array(1),'time','17:00','minutes',60,'timezone','UTC','teachers',jsonb_build_array(t)),'[]'::jsonb,true),
    ('enrollment.set',owned,jsonb_build_object('studentId',s,'from',current_date::text),'[]'::jsonb,true),
    ('enrollment.end',owned,jsonb_build_object('id',base||'/enrollment','until',(current_date+10)::text),'[]'::jsonb,true),
    ('tuition.set',fresh,jsonb_build_object('from',current_date::text,'amount',10000,'currency','AED','basis','lesson','units',1),audit,true),
    ('tuition.set',fresh,jsonb_build_object('from',current_date::text,'amount',10000,'discountedAmount',8000,'currency','AED','basis','lesson','units',1,'studentId',s),audit,true),
    ('rate.set',fresh,jsonb_build_object('teacherId',t,'from',current_date::text,'amount',5000,'currency','AED','basis','hour'),audit,true),
    ('receipt.record',fresh,jsonb_build_object('studentId',s,'amount',15000,'currency','AED','date',current_date::text,'reference','INITIAL','payer','Test','status','settled'),audit,true),
    ('tuition.set',owned,jsonb_build_object('from',current_date::text,'amount',10000,'currency','AED'),'[]'::jsonb,false),
    ('rate.set',owned,jsonb_build_object('teacherId',t,'from',current_date::text,'amount',5000,'currency','AED'),'[]'::jsonb,false),
    ('receipt.record',owned,jsonb_build_object('studentId',s,'amount',15000,'currency','AED','date',current_date::text,'reference','LATER','status','settled'),'[]'::jsonb,false),
    ('course.edit',teaching,'{"name":"Denied"}'::jsonb,'[]'::jsonb,false),
    ('course.edit',managed,'{"name":"Allowed"}'::jsonb,'[]'::jsonb,true),
    ('enrollment.set',managed,jsonb_build_object('studentId',s,'from',current_date::text),'[]'::jsonb,true),
    ('course.managers',owned,jsonb_build_object('teacherIds',jsonb_build_array(t)),'[]'::jsonb,false),
    ('session.attendance',teaching,jsonb_build_object('id',base||'/lesson','studentId',s,'status','present'),'[]'::jsonb,true),
    ('session.cancel',teaching,jsonb_build_object('id',base||'/lesson'),'[]'::jsonb,true),
    ('session.cancel_replace',teaching,jsonb_build_object('id',base||'/lesson'),'[]'::jsonb,true),
    ('session.reschedule',teaching,jsonb_build_object('id',base||'/lesson','date',(current_date+10)::text,'time','09:00'),'[]'::jsonb,true),
    ('session.cancel',managed,jsonb_build_object('id',base||'/lesson'),'[]'::jsonb,false),
    ('receipt.reverse',owned,'{}'::jsonb,'[]'::jsonb,false),
    ('earning.pay',owned,'{}'::jsonb,'[]'::jsonb,false)
  ) v(operation,cid,payload,audit_data,expected) loop
    command:=jsonb_build_object('id',base||'/check','type',item.operation,'courseId',item.cid,'data',item.payload);
    ok:=coalesce(private.teacher_cohort_command_allowed(t,command,item.audit_data),false)=item.expected;
    if not ok then raise exception 'Hosted permission mismatch for %',item.operation; end if;
    insert into teacher_permission_results values(item.operation||case when item.expected then ' allowed' else ' denied' end,true);
  end loop;
  update private.course_platform_records set data=jsonb_set(data,'{managerIds}','[]'::jsonb) where kind='courses' and id=owned;
  insert into teacher_permission_results values('Automatic creator assignment can be revoked',not coalesce(private.teacher_cohort_command_allowed(t,jsonb_build_object('type','course.edit','courseId',owned,'data',jsonb_build_object('name','Denied')),'[]'::jsonb),false));
  insert into teacher_permission_results values('New teacher cohort requires exactly its creator as manager',strpos(pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure),$check$and coalesce(c->'managerIds','[]'::jsonb)<>jsonb_build_array(p_actor::text))$check$)>0);
  insert into teacher_permission_results values('Browser cannot invoke privileged commit',not has_function_privilege('authenticated','public.course_platform_commit(uuid,bigint,jsonb)','execute'));
  insert into teacher_permission_results values('Anonymous callers cannot read private snapshot',not has_function_privilege('anon','public.course_platform_snapshot()','execute'));
end $$;
select action,passed from teacher_permission_results;
rollback;

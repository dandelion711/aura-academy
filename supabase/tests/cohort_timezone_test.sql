begin;
select plan(7);
do $$ begin
  perform private.assert_cohort_timezones('{"courses":[{"id":"c","timezone":"Asia/Shanghai"}],"plans":[{"courseId":"c","timezone":"Asia/Shanghai"}],"sessions":[{"courseId":"c","timezone":"Asia/Shanghai"}]}'::jsonb);
end $$;
select ok(true,'One cohort timezone is accepted for both plans and lessons');
select throws_ok($$select private.assert_cohort_timezones('{"courses":[{"id":"c","timezone":"Asia/Shanghai"}],"plans":[{"courseId":"c","timezone":"Asia/Dubai"}],"sessions":[]}'::jsonb)$$,'P0001','Timetables and lessons must use the cohort timezone. Refresh the editor.','A timetable cannot override the cohort zone');
select throws_ok($$select private.assert_cohort_timezones('{"courses":[{"id":"c","timezone":"Asia/Shanghai"}],"plans":[],"sessions":[{"courseId":"c","timezone":"Asia/Dubai"}]}'::jsonb)$$,'P0001','Timetables and lessons must use the cohort timezone. Refresh the editor.','A lesson cannot override the cohort zone');
select throws_ok($$select private.assert_cohort_timezones('{"courses":[{"id":"c","timezone":"Asia/Shanghai"}],"plans":[{"courseId":"c","timezone":"Asia/Shanghai","displayTimezone":"Asia/Dubai"}],"sessions":[]}'::jsonb)$$,'P0001','Timetables and lessons must use the cohort timezone. Refresh the editor.','Hidden recurrence overrides cannot be persisted');
select throws_ok($$select private.assert_cohort_timezones('{"courses":[],"plans":[],"sessions":[{"courseId":"missing","timezone":"UTC"}]}'::jsonb)$$,'P0001','Timetables and lessons must use the cohort timezone. Refresh the editor.','Records must belong to a cohort');
select ok(not has_function_privilege('anon','private.assert_cohort_timezones(jsonb)','EXECUTE'),'The validator is not exposed to anonymous clients');
select ok(not has_function_privilege('authenticated','private.assert_cohort_timezones(jsonb)','EXECUTE'),'The validator is not exposed to authenticated clients');
rollback;

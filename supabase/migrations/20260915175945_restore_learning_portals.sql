-- Keep the original SQL permission check and its projection hooks; allow the
-- narrowly scoped automatic replacement command for an assigned teacher.
do $$ declare definition text; begin
 select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
 definition := replace(definition, 'a->''command''->>''type''<>''session.attendance''', 'a->''command''->>''type'' not in (''session.attendance'',''session.cancel_replace'')');
 execute definition;
end $$;

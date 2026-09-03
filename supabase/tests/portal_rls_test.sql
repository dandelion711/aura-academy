begin;
select plan(20);

select has_table('public', 'profiles', 'profiles exists');
select has_table('public', 'classes', 'classes exists');
select has_table('public', 'class_teachers', 'class_teachers exists');
select has_table('public', 'class_schedule_slots', 'class_schedule_slots exists');
select has_table('public', 'monthly_classwork', 'monthly_classwork exists');
select has_view('public', 'lesson_attendance_register', 'lesson_attendance_register exists');

select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), 'profiles has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.classes'::regclass), 'classes has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.class_enrollments'::regclass), 'class_enrollments has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.lessons'::regclass), 'lessons has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.attendance'::regclass), 'attendance has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.billing_accounts'::regclass), 'billing_accounts has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.payments'::regclass), 'payments has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.performance'::regclass), 'performance has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.assignments'::regclass), 'assignments has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.assignment_submissions'::regclass), 'assignment_submissions has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.exam_results'::regclass), 'exam_results has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.certificates'::regclass), 'certificates has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.announcements'::regclass), 'announcements has RLS enabled');
select ok(
  'security_invoker=true' = any (
    select unnest(coalesce(reloptions, array[]::text[]))
    from pg_class
    where oid = 'public.lesson_attendance_register'::regclass
  ),
  'lesson_attendance_register uses invoker security'
);

select * from finish();
rollback;

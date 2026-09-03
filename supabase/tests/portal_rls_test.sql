begin;
select plan(15);

select has_table('public', 'profiles', 'profiles exists');
select has_table('public', 'classes', 'classes exists');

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

select * from finish();
rollback;

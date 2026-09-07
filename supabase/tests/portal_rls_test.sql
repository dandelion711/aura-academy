begin;
select plan(67);

select has_table('public', 'profiles', 'profiles exists');
select has_table('public', 'classes', 'classes exists');
select has_table('public', 'class_teachers', 'class_teachers exists');
select has_table('public', 'class_schedule_slots', 'class_schedule_slots exists');
select has_table('public', 'monthly_classwork', 'monthly_classwork exists');
select has_table('public', 'subjects', 'subjects exists');
select has_table('public', 'class_subjects', 'class_subjects exists');
select has_table('public', 'teaching_assignments', 'teaching_assignments exists');
select has_table('public', 'subject_schedule_slots', 'subject_schedule_slots exists');
select has_table('public', 'lesson_teachers', 'lesson_teachers exists');
select has_table('public', 'teacher_payment_profiles', 'teacher_payment_profiles exists');
select has_table('public', 'cohort_teacher_payment_rates', 'cohort_teacher_payment_rates exists');
select has_table('public', 'lesson_homework', 'lesson_homework exists');
select has_table('public', 'subject_performance', 'subject_performance exists');
select has_view('public', 'lesson_attendance_register', 'lesson_attendance_register exists');
select has_view('public', 'lesson_homework_register', 'lesson_homework_register exists');
select has_column('public', 'classes', 'status', 'cohorts have lifecycle status');
select has_column('public', 'lessons', 'class_subject_id', 'lessons belong to a cohort subject');
select has_column('public', 'billing_accounts', 'default_lesson_price', 'billing has default price');
select has_column('public', 'billing_accounts', 'discounted_lesson_price', 'billing has discounted price');
select has_column('public', 'announcements', 'audience', 'announcements have separate audiences');
select has_column('public', 'announcements', 'author_name', 'announcements retain an author display name');
select has_column('public', 'profiles', 'original_email', 'profiles retain the original login email');
select col_not_null('public', 'profiles', 'original_email', 'original login email is required');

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
select ok((select relrowsecurity from pg_class where oid = 'public.subjects'::regclass), 'subjects has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.class_subjects'::regclass), 'class_subjects has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.teaching_assignments'::regclass), 'teaching_assignments has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.subject_schedule_slots'::regclass), 'subject_schedule_slots has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.lesson_teachers'::regclass), 'lesson_teachers has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.teacher_payment_profiles'::regclass), 'teacher_payment_profiles has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.cohort_teacher_payment_rates'::regclass), 'cohort teacher payment rates have RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.lesson_homework'::regclass), 'lesson_homework has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.subject_performance'::regclass), 'subject_performance has RLS enabled');
select ok(
  'security_invoker=true' = any (
    select unnest(coalesce(reloptions, array[]::text[]))
    from pg_class
    where oid = 'public.lesson_attendance_register'::regclass
  ),
  'lesson_attendance_register uses invoker security'
);
select ok(
  'security_invoker=true' = any (
    select unnest(coalesce(reloptions, array[]::text[]))
    from pg_class
    where oid = 'public.lesson_homework_register'::regclass
  ),
  'lesson_homework_register uses invoker security'
);
select has_function('private', 'is_teacher_of_subject', array['uuid'], 'subject-scoped teacher authorization exists');
select has_function('private', 'refresh_future_lesson_teacher_rate', array[]::text[], 'future lesson payment snapshots refresh after rate changes');
select has_function('private', 'stamp_announcement_author', array[]::text[], 'announcement attribution is stamped server-side');
select has_function('private', 'ensure_student_billing_account', array[]::text[], 'student billing is initialized server-side');
select has_function('private', 'can_view_profile', array['uuid'], 'profile visibility handles cohort colleagues');
select has_function('private', 'preserve_original_profile_email', array[]::text[], 'original login preservation exists');
select has_function('private', 'sync_profile_login_email', array[]::text[], 'current Auth email synchronization exists');
select has_trigger('public', 'announcements', 'stamp_announcement_author', 'announcement attribution trigger exists');
select has_trigger('public', 'profiles', 'ensure_student_billing_account', 'student billing initialization trigger exists');
select has_trigger('auth', 'users', 'sync_profile_login_email', 'Auth email changes update the profile login');
select ok(
  not (select attnotnull from pg_attribute where attrelid = 'public.assignments'::regclass and attname = 'created_by'),
  'assignments preserve content when an author is deleted'
);
select ok(
  not (select attnotnull from pg_attribute where attrelid = 'public.announcements'::regclass and attname = 'author_id'),
  'announcements preserve content when an author is deleted'
);
select ok(
  not (select attnotnull from pg_attribute where attrelid = 'public.monthly_classwork'::regclass and attname = 'updated_by'),
  'monthly classwork can clear a deleted updater'
);
select ok(
  not (select attnotnull from pg_attribute where attrelid = 'public.teaching_assignments'::regclass and attname = 'teacher_id'),
  'teaching assignments can retain history after teacher deletion'
);
select ok(
  not (select attnotnull from pg_attribute where attrelid = 'public.subject_performance'::regclass and attname = 'updated_by'),
  'subject performance can clear a deleted updater'
);
select is(
  (select confdeltype::text from pg_constraint where conname = 'teaching_assignments_teacher_id_fkey'),
  'n',
  'teacher deletion detaches preserved teaching assignments'
);
select is(
  (select confdeltype::text from pg_constraint where conname = 'lesson_teachers_teacher_id_fkey'),
  'c',
  'teacher deletion removes payroll lesson rows'
);
select is(
  (select confdeltype::text from pg_constraint where conname = 'lesson_homework_student_id_fkey'),
  'c',
  'student deletion removes lesson homework rows'
);
select is(
  (select confdeltype::text from pg_constraint where conname = 'subject_performance_student_id_fkey'),
  'c',
  'student deletion removes subject performance rows'
);

select * from finish();
rollback;

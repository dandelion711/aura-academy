begin;
select no_plan();

insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
values
  ('af000000-0000-4000-8000-000000000001', 'profile-one@example.invalid', now(), '{"role":"student"}', '{"full_name":"First Student"}'),
  ('af000000-0000-4000-8000-000000000002', 'profile-two@example.invalid', now(), '{"role":"student"}', '{"full_name":"Second Student"}');

select set_config('request.jwt.claim.sub', 'af000000-0000-4000-8000-000000000001', true);
set local role authenticated;

update public.profiles set full_name = '  Updated Student  ', birth_date = '2000-02-29'
where id = auth.uid();
select is((select full_name from public.profiles where id = auth.uid()), 'Updated Student', 'self name updates are trimmed and saved');
select is((select birth_date from public.profiles where id = auth.uid()), date '2000-02-29', 'birth date is saved as a calendar date');

select throws_ok(
  $$update public.profiles set full_name = '   ' where id = auth.uid()$$,
  '22023', 'Name is required.', 'blank names are rejected'
);
select throws_ok(
  $$update public.profiles set full_name = repeat('a', 201) where id = auth.uid()$$,
  '22023', 'Name must contain at most 200 characters.', 'oversized names are rejected'
);
select throws_ok(
  $$update public.profiles set birth_date = current_date + 1 where id = auth.uid()$$,
  '23514', 'new row for relation "profiles" violates check constraint "profiles_birth_date_valid"', 'future birth dates are rejected'
);
select throws_ok(
  $$update public.profiles set role = 'admin' where id = auth.uid()$$,
  '42501', 'permission denied for table profiles', 'profile editing cannot escalate account roles'
);

update public.profiles set full_name = 'Unwanted edit', birth_date = '1999-01-01'
where id = 'af000000-0000-4000-8000-000000000002';
update public.profiles set birth_date = null where id = auth.uid();
select is((select birth_date from public.profiles where id = auth.uid()), null::date, 'birth date can be removed');

reset role;
select is((select full_name from public.profiles where id = 'af000000-0000-4000-8000-000000000002'), 'Second Student', 'another student cannot change a profile name');
select is((select birth_date from public.profiles where id = 'af000000-0000-4000-8000-000000000002'), null::date, 'another student cannot change a birth date');
select ok(not has_column_privilege('anon', 'public.profiles', 'birth_date', 'UPDATE'), 'anonymous profile updates are forbidden');
select finish();
rollback;

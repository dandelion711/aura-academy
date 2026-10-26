// Real course-engine snapshots round-trip through isolated PostgreSQL and projections.
import { emptyState, execute, addDays } from "../src/lib/course-platform/domain.ts";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const admin = "fc000000-0000-4000-8000-000000000001";
const teacher = "fc000000-0000-4000-8000-000000000002";
const student = "fc000000-0000-4000-8000-000000000003";
const unrelated = "fc000000-0000-4000-8000-000000000004";
const now = new Date().toISOString();
const today = now.slice(0, 10),
  start = addDays(today, -40),
  end = addDays(today, -2);
const before = `${addDays(start, -1)}T00:00:00Z`;
let n = 0;
const command = (type, data = {}) => ({
  id: `finished-db-${++n}`,
  type,
  data,
  courseId: type === "course.create" ? undefined : "finished-db",
  reason: "Finished cohort integration",
});
const actor = { id: admin, role: "admin", active: true };
const initial = execute(
  emptyState(),
  [
    command("course.create", {
      id: "finished-db",
      name: "Finish and wrap up",
      start,
      end,
      timezone: "UTC",
      subjects: [{ id: "english", name: "Finished English" }],
    }),
    command("plan.set", {
      subjectId: "english",
      from: start,
      until: end,
      days: [1],
      time: "12:00",
      minutes: 60,
      teachers: [teacher],
    }),
    command("enrollment.set", { studentId: student, from: start, until: end }),
    command("tuition.set", { from: start, amount: 10000, currency: "AED" }),
    command("course.status", { status: "active" }),
    command("receipt.record", {
      studentId: student,
      amount: 15000,
      currency: "AED",
      date: before.slice(0, 10),
    }),
  ],
  actor,
  before,
  0,
);
const finished = execute(
  initial,
  [command("course.status", { status: "finished" })],
  actor,
  now,
  initial.revision,
);
const receipt = command("receipt.record", {
  studentId: student,
  amount: 2500,
  currency: "AED",
  date: today,
  status: "settled",
  reference: "Final payment",
});
const paid = execute(
  finished,
  [receipt],
  { id: teacher, role: "teacher", active: true },
  now,
  finished.revision,
);
const reopened = execute(
  paid,
  [command("course.status", { status: "active" })],
  actor,
  now,
  paid.revision,
);
const json = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;
const directory = mkdtempSync(join(tmpdir(), "aura-finished-db-"));
const file = join(directory, "finished.sql");
writeFileSync(
  file,
  `begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('${admin}','finished-admin@example.invalid',now(),'{"role":"admin"}','{}'),
('${teacher}','finished-teacher@example.invalid',now(),'{"role":"teacher"}','{}'),
('${student}','finished-student@example.invalid',now(),'{"role":"student"}','{}'),
('${unrelated}','finished-other@example.invalid',now(),'{"role":"teacher"}','{}');
update public.profiles set status='active' where id in ('${admin}','${teacher}','${student}','${unrelated}');
select set_config('request.jwt.claim.sub','${admin}',true);
select is(public.course_platform_commit('${admin}',0,${json(initial)}),1::bigint,'Active snapshot persists');
select is(public.course_platform_commit('${admin}',1,${json(finished)}),2::bigint,'Finished snapshot persists');
set constraints check_finished_cohort_lessons immediate;
select is((select status::text from public.classes where course_platform_id='finished-db'),'finished','Relational cohort carries finished status');
select ok(not (select is_active from public.classes where course_platform_id='finished-db'),'Finished cohort is inactive in legacy active queries');
select is((select data->>'status' from private.course_platform_records where kind='courses' and id='finished-db'),'finished','Reload preserves finished lifecycle');
select is((select count(*)::integer from public.lessons where class_id=private.course_platform_uuid('finished-db')),${initial.sessions.length},'Lesson history survives finishing');
select is((select count(*)::integer from public.lesson_homework where student_id='${student}'),${initial.sessions.length},'Homework history survives finishing');
select is((select data->>'amount' from private.course_platform_records where kind='events' limit 1),'15000','Original receipt survives finishing');
select set_config('request.jwt.claim.sub','${student}',true);
set local role authenticated;
select is((select count(*)::integer from public.lessons l join public.classes c on c.id=l.class_id where c.course_platform_id='finished-db'),${initial.sessions.length},'Student RLS retains access to finished lesson history');
select is((select count(*)::integer from public.lesson_homework where student_id='${student}'),${initial.sessions.length},'Student RLS retains finished homework');
reset role;
select set_config('request.jwt.claim.sub','${admin}',true);
select ok(private.teacher_cohort_command_allowed('${teacher}',${json(receipt)},'[]'::jsonb),'Former teacher may collect final payment after dated teaching ends');
select ok(not private.teacher_cohort_command_allowed('${unrelated}',${json(receipt)},'[]'::jsonb),'Unrelated teacher cannot collect payment');
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json(command("plan.set", {}))},'[]'::jsonb),'Finished timetable edits remain blocked');
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json(command("course.status", { status: "finished" }))},'[]'::jsonb),'Teachers cannot change cohort lifecycle');
select is(public.course_platform_commit('${teacher}',2,${json(paid)}),3::bigint,'Final teacher receipt commits authoritatively');
select is((select count(*)::integer from private.course_platform_records where kind='events'),2,'Both receipts remain available');
select throws_ok('insert into public.lessons(class_id,title,starts_at,duration_minutes) values(private.course_platform_uuid(''finished-db''),''Unexpected teaching'',now()+interval ''1 day'',60)',
'P0001','Use the course workspace to edit this managed cohort','Managed cohort rejects direct future lesson writes');
select is(public.course_platform_commit('${admin}',3,${json(reopened)}),4::bigint,'Explicit reopening persists');
select ok((select is_active from public.classes where course_platform_id='finished-db'),'Reopening restores active flag');
select is((select count(*)::integer from private.course_platform_records where kind='events'),2,'Reopening preserves receipts');
-- Legacy cohorts receive the same status and future-lesson protections.
insert into public.classes(id,name,status,level) values('fc100000-0000-4000-8000-000000000001','Legacy finalization','active','B1');
insert into public.lessons(class_id,title,starts_at,duration_minutes) values('fc100000-0000-4000-8000-000000000001','Upcoming legacy lesson',now()+interval '1 day',60);
select throws_ok('update public.classes set status=''finished'' where id=''fc100000-0000-4000-8000-000000000001''',
'P0001','Resolve upcoming or ongoing lessons before marking this cohort as finished','Legacy cohorts cannot finish with upcoming teaching');
update public.lessons set status='cancelled' where class_id='fc100000-0000-4000-8000-000000000001';
update public.classes set status='finished' where id='fc100000-0000-4000-8000-000000000001';
select ok(not (select is_active from public.classes where id='fc100000-0000-4000-8000-000000000001'),'Legacy finish synchronizes active flag');
select throws_ok('insert into public.lessons(class_id,title,starts_at,duration_minutes) values(''fc100000-0000-4000-8000-000000000001'',''Unexpected teaching'',now()+interval ''1 day'',60)',
'P0001','Reopen this finished cohort before adding students or scheduling lessons','Legacy finished cohort rejects future lessons');
select * from finish();
rollback;`,
);
try {
  process.exitCode =
    spawnSync(process.execPath, ["scripts/test-database.mjs", file], { stdio: "inherit" }).status ??
    1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}

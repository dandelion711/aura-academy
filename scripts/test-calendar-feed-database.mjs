// Isolated PostgreSQL verification against a real course-engine projection.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { emptyState, execute } from "../src/lib/course-platform/domain.ts";
import { filterCourseState } from "../src/lib/course-platform/access.ts";
import { participates } from "../src/lib/course-platform/portal-adapter.ts";

const admin = "a1000000-0000-4000-8000-000000000001";
const student = "a1000000-0000-4000-8000-000000000002";
const other = "a1000000-0000-4000-8000-000000000003";
const teacher = "a1000000-0000-4000-8000-000000000004";
const otherTeacher = "a1000000-0000-4000-8000-000000000006";
const audit = "a1000000-0000-4000-8000-000000000005";
let serial = 0;
const command = (type, data, courseId = "calendar-course") => ({
  id: `calendar-command-${++serial}`,
  type,
  data,
  courseId: type === "course.create" ? undefined : courseId,
  reason: "Calendar integration test",
});
const now = "2098-12-01T00:00:00Z";
const actor = { id: admin, role: "admin", active: true };
const state = execute(
  emptyState(),
  [
    command(
      "course.create",
      {
        id: "calendar-course",
        name: "Personal mathematics",
        timezone: "America/New_York",
        start: "2099-01-01",
        end: "2099-02-01",
        subjects: [{ id: "math", name: "Mathematics" }],
      },
      undefined,
    ),
    command("plan.set", {
      subjectId: "math",
      from: "2099-01-01",
      days: [1],
      time: "17:00",
      minutes: 60,
      teachers: [teacher],
    }),
    command("enrollment.set", {
      id: "calendar-enrollment",
      studentId: student,
      from: "2099-01-01",
      until: "2099-01-28",
    }),
    command("enrollment.set", { studentId: other, from: "2099-01-15" }),
    command("enrollment.pause", {
      id: "calendar-enrollment",
      from: "2099-01-12",
      until: "2099-01-20",
    }),
    command("tuition.set", { from: "2099-01-01", amount: 10000, currency: "USD" }),
    command("rate.set", { teacherId: teacher, from: "2099-01-01", amount: 5000, currency: "USD" }),
    command("course.status", { status: "active" }),
    command(
      "course.create",
      {
        id: "calendar-draft-course",
        name: "Unpublished draft",
        timezone: "America/New_York",
        start: "2099-01-01",
        end: "2099-02-01",
        subjects: [{ id: "draft-math", name: "Draft Math" }],
      },
      undefined,
    ),
    command(
      "plan.set",
      {
        subjectId: "draft-math",
        from: "2099-01-01",
        days: [2],
        time: "18:00",
        minutes: 60,
        teachers: [teacher],
      },
      "calendar-draft-course",
    ),
  ],
  actor,
  now,
  0,
);
const expected = state.sessions.filter(
  (lesson) => lesson.courseId === "calendar-course" && participates(state, student, lesson),
);
const otherExpected = state.sessions.filter(
  (lesson) => lesson.courseId === "calendar-course" && participates(state, other, lesson),
);
const teacherExpected = filterCourseState(state, teacher, "teacher").sessions.filter(
  (lesson) => lesson.courseId === "calendar-course" && lesson.status !== "cancelled",
);
const pausedLesson = state.sessions.find(
  (lesson) => lesson.courseId === "calendar-course" && !participates(state, student, lesson),
);
assert.ok(expected.length > 0 && expected.length < teacherExpected.length);
assert.ok(state.sessions.some((lesson) => lesson.courseId === "calendar-draft-course"));
assert.notDeepEqual(
  expected.map((l) => l.id),
  otherExpected.map((l) => l.id),
);
const movedLesson = expected[0];
const moved = execute(
  state,
  [command("session.reschedule", { id: movedLesson.id, date: movedLesson.date, time: "18:00" })],
  actor,
  now,
  state.revision,
);
const cancelled = execute(
  moved,
  // Teacher cancellation now requires a replacement, which this student's
  // bounded enrollment cannot cover. Test removal through the admin outcome.
  [command("session.outcome", { id: movedLesson.id, status: "cancelled" })],
  actor,
  now,
  moved.revision,
);
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const json = (value) => `${quote(JSON.stringify(value))}::jsonb`;
const exportedIds = (who) =>
  `(select coalesce(jsonb_agg(item->>'id' order by item->>'id'), '[]') from jsonb_array_elements(public.read_student_calendar_feed((select id from calendar_test_feeds where student_id='${who}'))) item)`;
const expectedIds = (lessons) =>
  `(select coalesce(jsonb_agg(private.course_platform_uuid(id)::text order by private.course_platform_uuid(id)::text), '[]') from jsonb_array_elements_text(${json(lessons.map((l) => l.id))}) id)`;
const read = `public.read_student_calendar_feed((select id from calendar_test_feeds where student_id='${student}'))`;
const readTeacher = `public.read_student_calendar_feed((select id from calendar_test_feeds where student_id='${teacher}'))`;
const readOtherTeacher = `public.read_student_calendar_feed((select id from calendar_test_feeds where student_id='${otherTeacher}'))`;
const lessonId = `private.course_platform_uuid(${quote(movedLesson.id)})`;
const directory = mkdtempSync(join(tmpdir(), "aura-calendar-db-"));
const path = join(directory, "calendar.sql");
try {
  writeFileSync(
    path,
    `begin;
select no_plan();
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
('${admin}','calendar-admin@example.invalid','{"role":"admin"}','{"full_name":"Calendar admin"}'),
('${student}','calendar-student@example.invalid','{"role":"student"}','{"full_name":"Calendar student"}'),
('${other}','calendar-other@example.invalid','{"role":"student"}','{"full_name":"Calendar other"}'),
('${teacher}','calendar-teacher@example.invalid','{"role":"teacher"}','{"full_name":"Calendar teacher"}'),
('${otherTeacher}','calendar-other-teacher@example.invalid','{"role":"teacher"}','{"full_name":"Calendar other teacher"}'),
('${audit}','calendar-audit@example.invalid','{"role":"student","lighthouse_audit":true}','{"full_name":"Audit student"}');
update public.profiles set status='active' where id in ('${admin}','${student}','${other}','${teacher}','${otherTeacher}','${audit}');
select is(public.course_platform_commit('${admin}',0,${json(state)}),1::bigint,'Engine state projects before calendar export');
select is(public.manage_student_calendar_feed('${student}','status'),null::uuid,'Status does not create a feed');
select is(public.manage_student_calendar_feed('${teacher}','status'),null::uuid,'Teacher status does not create a feed');
create temporary table calendar_test_feeds(student_id uuid, id uuid);
insert into calendar_test_feeds values
('${student}',public.manage_student_calendar_feed('${student}','enable')),
('${other}',public.manage_student_calendar_feed('${other}','enable')),
('${teacher}',public.manage_student_calendar_feed('${teacher}','enable')),
('${otherTeacher}',public.manage_student_calendar_feed('${otherTeacher}','enable'));
select is(public.manage_student_calendar_feed('${student}','enable'),(select id from calendar_test_feeds where student_id='${student}'),'Enable retries preserve an existing subscription');
select is(public.manage_student_calendar_feed('${teacher}','enable'),(select id from calendar_test_feeds where student_id='${teacher}'),'Teacher enable retries preserve an existing subscription');
select is((select count(distinct id) from calendar_test_feeds),4::bigint,'Students and teachers receive separate feed identities');
select is(${exportedIds(student)},${expectedIds(expected)},'Feed matches frontend participation including pauses and leave date');
select is(${exportedIds(other)},${expectedIds(otherExpected)},'A late-joining student has their own eligible schedule');
select is(${exportedIds(teacher)},${expectedIds(teacherExpected)},'Teacher feed matches assigned non-draft lessons');
select is(${readOtherTeacher},'[]'::jsonb,'An unassigned teacher receives an empty calendar feed');
savepoint historical_attendance;
update private.course_platform_records set data=jsonb_set(data,'{attendance}',jsonb_build_object('${student}',jsonb_build_object('status','present')))
where kind='sessions' and id=${quote(pausedLesson.id)};
select is(jsonb_array_length(${read}),${expected.length + 1},'Retained attendance history remains visible outside enrollment eligibility');
update private.course_platform_records set data=jsonb_set(data,'{attendance}',jsonb_build_object('${student}',null))
where kind='sessions' and id=${quote(pausedLesson.id)};
select is(jsonb_array_length(${read}),${expected.length},'Null attendance does not grant access to an ineligible lesson');
rollback to savepoint historical_attendance;
select ok(not exists(select 1 from jsonb_array_elements(${read}) item where item ?| array['student_id','attendance','meeting_url','notes']),'No attendance, student identities or meeting credentials are exported');
select is(public.course_platform_commit('${admin}',1,${json(moved)}),2::bigint,'Rescheduling uses the real course engine');
select is((select item->>'starts_at' from jsonb_array_elements(${read}) item where item->>'id'=${lessonId}::text)::timestamptz,${quote(moved.sessions.find((l) => l.id === movedLesson.id).startsAt)}::timestamptz,'Moved event retains identity and changes its instant');
select ok((select (item->>'revision')::integer>0 from jsonb_array_elements(${read}) item where item->>'id'=${lessonId}::text),'Movement advances the persistent event revision');
create temporary table calendar_revision_before as select revision from private.lesson_calendar_versions where lesson_id=${lessonId};
select set_config('aura.course_projection','on',true);
update public.classes set name='Renamed calendar class' where course_platform_id='calendar-course';
select set_config('aura.course_projection','off',true);
select ok((select revision from private.lesson_calendar_versions where lesson_id=${lessonId})>(select revision from calendar_revision_before),'Class-name edits advance exported event revisions');
select is(public.course_platform_commit('${admin}',2,${json(cancelled)}),3::bigint,'Cancellation uses the real course engine');
select ok(not exists(select 1 from jsonb_array_elements(${read}) item where item->>'id'=${lessonId}::text),'Cancelled event leaves the complete feed');
select ok(not exists(select 1 from jsonb_array_elements(${readTeacher}) item where item->>'id'=${lessonId}::text),'Cancelled event also leaves the teacher feed');
savepoint restored_lesson;
select set_config('aura.course_projection','on',true);
update private.course_platform_records set data=jsonb_set(data,'{status}','"planned"'::jsonb)
where kind='sessions' and id=${quote(movedLesson.id)};
update public.lessons set status='scheduled' where id=${lessonId};
select ok(exists(select 1 from jsonb_array_elements(${read}) item where item->>'id'=${lessonId}::text),'Restored lesson returns under its original event identity');
delete from public.lessons where id=${lessonId};
select ok(not exists(select 1 from jsonb_array_elements(${read}) item where item->>'id'=${lessonId}::text),'A deleted lesson is not exported');
rollback to savepoint restored_lesson;
update public.profiles set status='paused' where id='${student}';
select is(${read},null::jsonb,'Deactivated accounts cannot fetch a feed');
update public.profiles set status='active' where id='${student}';
update auth.users set banned_until=now()+interval '1 day' where id='${student}';
select is(${read},null::jsonb,'Banned accounts cannot fetch a feed');
update auth.users set banned_until=null where id='${student}';
update public.profiles set status='archived' where id='${teacher}';
select is(${readTeacher},null::jsonb,'Archived teachers cannot fetch a feed');
update public.profiles set status='active' where id='${teacher}';
select throws_ok($$select public.manage_student_calendar_feed('${admin}','enable')$$,'P0001','calendar_access_denied','Admins cannot mint personal lesson feeds');
select is(public.manage_student_calendar_feed('${teacher}','revoke'),null::uuid,'Teacher can revoke future feed access');
select is(${readTeacher},null::jsonb,'Revoked teacher feed IDs cannot retrieve schedules');
select ok(public.manage_student_calendar_feed('${teacher}','enable')<>(select id from calendar_test_feeds where student_id='${teacher}'),'Re-enabling creates a new teacher feed identity');
select throws_ok($$select public.manage_student_calendar_feed('${audit}','enable')$$,'P0001','audit_read_only','Audit accounts cannot create feeds through the database');
select throws_ok($$select public.manage_student_calendar_feed('${audit}','revoke')$$,'P0001','audit_read_only','Audit accounts cannot revoke feeds through the database');
select is(public.manage_student_calendar_feed('${audit}','status'),null::uuid,'Audit accounts retain read access');
select is(public.manage_student_calendar_feed('${student}','revoke'),null::uuid,'Owner can revoke future feed access');
select is(${read},null::jsonb,'Revoked feed IDs cannot retrieve schedules');
select ok(public.read_student_calendar_feed((select id from calendar_test_feeds where student_id='${other}')) is not null,'Revocation does not affect another student');
select ok(public.manage_student_calendar_feed('${student}','enable')<>(select id from calendar_test_feeds where student_id='${student}'),'Re-enabling creates a new feed identity');
select ok(not has_function_privilege('anon','public.read_student_calendar_feed(uuid)','execute'),'Anonymous callers cannot bypass feed signatures');
select ok(not has_function_privilege('authenticated','public.read_student_calendar_feed(uuid)','execute'),'Signed-in callers cannot fetch another student by ID');
select ok(not has_function_privilege('authenticated','public.manage_student_calendar_feed(uuid,text)','execute'),'Signed-in callers cannot choose a feed owner');
select ok(not has_table_privilege('authenticated','private.student_calendar_feeds','select'),'Feed records are not exposed to students');
select finish();
rollback;
`,
  );
  const result = spawnSync(process.execPath, ["scripts/test-database.mjs", path], {
    stdio: "inherit",
  });
  assert.equal(result.status, 0, "Calendar feed database assertions must pass");
} finally {
  rmSync(directory, { recursive: true, force: true });
}

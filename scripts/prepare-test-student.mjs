// Creates reviewable seed SQL; it never connects to or mutates a database.
import { emptyState, execute } from "../src/lib/course-platform/domain.ts";
import { writeFileSync, readFileSync } from "node:fs";
const student = "__TEST_STUDENT__",
  teacher = "__TEST_TEACHER__",
  admin = "__TEST_ADMIN__";
const prefix = "test-student-evaluations";
const scenarios = [
  ["midterm", "TEST 01 · Midterm evaluation required", false, 0],
  ["final", "TEST 02 · Final evaluation required", false, 1],
  ["empty", "TEST 03 · No exam records yet", false, 2],
  ["waiver", "TEST 04 · Administrator-approved waiver", false, 3],
  ["existing", "TEST 05 · Existing records unlocked", false, 4],
  ["completed", "TEST 06 · Completed evaluations & certificate", true, 5],
  ["revoked", "TEST 07 · Revoked certificate", true, 6],
];
let number = 0;
const commands = [];
function command(type, data, courseId) {
  commands.push({
    id: `${prefix}-command-${++number}`,
    type,
    data,
    courseId,
    reason: "Synthetic testing for test.student@aura.academy only",
  });
}
for (const [key, name, completed, day] of scenarios) {
  const courseId = `${prefix}-${key}`;
  const start = completed || key === "midterm" ? "2026-09-01" : "2026-10-01";
  command(
    "course.create",
    {
      id: courseId,
      name,
      languageCode: "ZHO",
      start,
      end: completed ? "2026-09-30" : "2026-10-31",
      subjects: [{ id: "chinese", name: "TEST Chinese language" }],
      timezone: "Asia/Dubai",
    },
    undefined,
  );
  command("course.edit", { level: "TEST A1" }, courseId);
  command(
    "plan.set",
    {
      subjectId: "chinese",
      from: start,
      days: [day],
      time: "04:00",
      minutes: 60,
      teachers: [teacher],
    },
    courseId,
  );
  command("enrollment.set", { studentId: student, from: start }, courseId);
  command(
    "tuition.set",
    { from: start, amount: key === "midterm" ? 1000 : 0, currency: "USD" },
    courseId,
  );
  command("rate.set", { teacherId: teacher, from: start, amount: 0, currency: "USD" }, courseId);
  command("course.status", { status: "active" }, courseId);
}
command(
  "receipt.record",
  {
    studentId: student,
    amount: 5000,
    currency: "USD",
    date: "2026-09-01",
    reference: "TEST ONLY · No real money",
  },
  `${prefix}-midterm`,
);
const receiptCommand = commands.pop();
let state = execute(
  emptyState(),
  commands,
  { id: admin, role: "admin", active: true },
  "2026-08-01T00:00:00.000Z",
  0,
);
const past = state.sessions.filter(
  (s) => s.courseId === `${prefix}-midterm` && s.date < "2026-10-01",
);
const attendanceCommands = past.slice(0, 4).map((s, i) => ({
  id: `${prefix}-attendance-${i}`,
  type: "session.attendance",
  courseId: s.courseId,
  reason: "Synthetic attendance for test student only",
  data: {
    id: s.id,
    studentId: student,
    status: ["present", "late", "absent", "excused"][i],
    historical: true,
  },
}));
state = execute(
  state,
  [receiptCommand, ...attendanceCommands],
  { id: admin, role: "admin", active: true },
  "2026-10-10T00:00:00.000Z",
  state.revision,
);
if (
  state.enrollments.some((e) => e.studentId !== student) ||
  state.obligations.some((o) => o.studentId !== student)
)
  throw new Error("Fixture includes another student");
const template = readFileSync("supabase/fixtures/testing/test-student-template.sql", "utf8");
writeFileSync(
  "supabase/fixtures/testing/test-student-setup.sql",
  template.replace("__FIXTURE_STATE_JSON__", JSON.stringify(state).replaceAll("'", "''")),
);
console.log(
  `Prepared ${state.courses.length} test courses and ${state.sessions.length} lessons for one student.`,
);

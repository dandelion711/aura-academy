// Uses disposable, pre-provisioned accounts. Never prints credentials.
// AURA_COURSE_TEST_ACCOUNTS points to a mode-0600 JSON file with id,role,token.
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((x) => x.includes("="))
    .map((x) => {
      const i = x.indexOf("=");
      return [x.slice(0, i), x.slice(i + 1).replace(/^['"]|['"]$/g, "")];
    }),
);
const url = env.VITE_SUPABASE_URL,
  key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
const accounts = JSON.parse(readFileSync(process.env.AURA_COURSE_TEST_ACCOUNTS, "utf8"));
const [admin, student, teacher, stranger] = accounts;
const courseId = randomUUID(),
  draftId = randomUUID(),
  ids = [];
let passed = 0;
const check = (condition, label) => {
  assert.ok(condition, label);
  passed++;
  console.log(`PASS ${label}`);
};
const command = (type, data = {}, cid = courseId) => {
  const id = randomUUID();
  ids.push(id);
  return { id, type, data, courseId: cid, reason: "Disposable hosted validation" };
};
async function api(a, body) {
  const r = await fetch(`${url}/functions/v1/course-platform`, {
    method: "POST",
    headers: {
      apikey: key,
      ...(a ? { Authorization: `Bearer ${a.token}` } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return { status: r.status, ...(await r.json()) };
}
async function apply(commands, a = admin) {
  const p = await api(a, { action: "preview", commands });
  assert.equal(p.status, 200, p.error);
  const r = await api(a, { action: "apply", commands, token: p.token, acknowledgeIssues: true });
  assert.equal(r.status, 200, r.error);
  return { p, r };
}
writeFileSync(
  "/tmp/aura-live-fixture.json",
  JSON.stringify({ courseId, draftId, ids, accounts: accounts.map((a) => a.id) }),
  { mode: 0o600 },
);
try {
  const commands = [
    command(
      "course.create",
      {
        id: courseId,
        name: "Disposable hosted validation",
        start: "2026-10-01",
        end: "2026-10-31",
        timezone: "Asia/Dubai",
        subjects: [{ id: "math", name: "Validation mathematics" }],
      },
      undefined,
    ),
    command("plan.set", {
      subjectId: "math",
      from: "2026-10-01",
      days: [1],
      time: "12:00",
      minutes: 60,
      teachers: [teacher.id],
    }),
    command("enrollment.set", { studentId: student.id, from: "2026-10-01" }),
    command("tuition.set", { from: "2026-10-01", amount: 10000, currency: "AED" }),
    command("rate.set", {
      teacherId: teacher.id,
      from: "2026-10-01",
      amount: 5000,
      currency: "AED",
    }),
    command("course.status", { status: "active" }),
    command("receipt.record", {
      studentId: student.id,
      amount: 15000,
      currency: "AED",
      date: "2026-09-13",
      reference: "Disposable validation",
    }),
  ];
  delete commands[0].courseId;
  check((await api(null, { action: "load" })).status === 401, "Unauthenticated request rejected");
  const p = await api(admin, { action: "preview", commands });
  assert.equal(p.status, 200, p.error);
  check(
    (await api(admin, { action: "load" })).state.courses.every((c) => c.id !== courseId),
    "Preview does not persist",
  );
  check(
    (await api(admin, { action: "draft", id: draftId, commands })).saved,
    "Draft saved independently",
  );
  const r = await api(admin, {
    action: "apply",
    commands,
    token: p.token,
    acknowledgeIssues: true,
  });
  assert.equal(r.status, 200, r.error);
  check(
    r.state.sessions.filter((l) => l.courseId === courseId).length === 4,
    "Combined timetable, enrollment, tuition and receipt committed",
  );
  const replay = await api(admin, {
    action: "apply",
    commands,
    token: p.token,
    acknowledgeIssues: true,
  });
  check(
    replay.replayed && replay.state.revision === r.state.revision,
    "Identical retry does not double-charge",
  );
  check(
    (await api(admin, { action: "load" })).state.drafts.some((d) => d.id === draftId),
    "Draft survives concurrent publication",
  );
  const own = await api(student, { action: "load" });
  check(
    own.state.obligations.length === 4 &&
      own.state.events.length === 1 &&
      own.state.earnings.length === 0 &&
      own.state.audit.length === 0,
    "Student sees own tuition without payroll or private audit",
  );
  const other = await api(stranger, { action: "load" });
  check(
    !other.state.courses.some((c) => c.id === courseId) && other.state.events.length === 0,
    "Unrelated student sees no test cohort or payments",
  );
  const teaching = await api(teacher, { action: "load" });
  check(
    teaching.state.sessions.length === 4 &&
      teaching.state.events.length === 0 &&
      teaching.state.obligations.length === 0,
    "Teacher sees assignments without student finances",
  );
  check(
    (
      await api(student, {
        action: "preview",
        commands: [command("course.edit", { name: "Forbidden" })],
      })
    ).status === 403,
    "Student cannot edit course",
  );
  check(
    (
      await api(teacher, {
        action: "preview",
        commands: [command("tuition.set", { from: "2026-10-01", amount: 1, currency: "AED" })],
      })
    ).status === 403,
    "Teacher cannot alter tuition",
  );
  const attendance = command("session.attendance", {
    id: teaching.state.sessions[0].id,
    studentId: student.id,
    status: "excused",
  });
  await apply([attendance], teacher);
  check(true, "Assigned teacher attendance commits through restricted path");
  const first = [command("course.edit", { name: "First edit" })],
    second = [command("course.edit", { name: "Second edit" })];
  const stale = await api(admin, { action: "preview", commands: first });
  await apply(second);
  check(
    (
      await api(admin, {
        action: "apply",
        commands: first,
        token: stale.token,
        acknowledgeIssues: true,
      })
    ).status === 409,
    "Stale preview rejected after competing edit",
  );
  const a = [command("course.edit", { name: "Race A" })],
    b = [command("course.edit", { name: "Race B" })];
  const [pa, pb] = await Promise.all([
    api(admin, { action: "preview", commands: a }),
    api(admin, { action: "preview", commands: b }),
  ]);
  const race = await Promise.all([
    api(admin, { action: "apply", commands: a, token: pa.token, acknowledgeIssues: true }),
    api(admin, { action: "apply", commands: b, token: pb.token, acknowledgeIssues: true }),
  ]);
  check(
    race.filter((x) => x.status === 200).length === 1,
    "Two concurrent commits have exactly one winner",
  );
  const receipt = r.state.events.find((e) => e.reference === "Disposable validation");
  const after = await apply([
    command("tuition.set", { from: "2026-10-01", amount: 12000, currency: "AED" }),
  ]);
  check(
    isDeepStrictEqual(
      after.r.state.events.find((e) => e.id === receipt.id),
      receipt,
    ),
    "Pricing edit preserves settled receipt",
  );
  await api(admin, { action: "draft", id: draftId, commands: [], remove: true });
  check(
    !(await api(admin, { action: "load" })).state.drafts.some((d) => d.id === draftId),
    "Saved draft can be removed",
  );
  console.log(
    JSON.stringify({
      passed,
      courseId,
      revision: (await api(admin, { action: "load" })).state.revision,
    }),
  );
} finally {
  writeFileSync(
    "/tmp/aura-live-fixture.json",
    JSON.stringify({ courseId, draftId, ids, accounts: accounts.map((a) => a.id) }),
    { mode: 0o600 },
  );
}

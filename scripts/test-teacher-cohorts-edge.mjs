// Execute the actual Edge Function handler with isolated Auth/database adapters.
// SQL commit permissions are independently tested by test-teacher-cohorts-database.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { emptyState, execute, addDays } from "../src/lib/course-platform/domain.ts";
import { paymentCommand } from "../src/lib/course-platform/payment.ts";
import {
  newCohortSetup,
  buildCohortSetupCommands,
  setupStudent,
} from "../src/lib/course-platform/cohort-setup.ts";
const T = "fc000000-0000-4000-8000-000000000001",
  A = "fc000000-0000-4000-8000-000000000002";
const S = "fc000000-0000-4000-8000-000000000003",
  N = "fc000000-0000-4000-8000-000000000004",
  O = "fc000000-0000-4000-8000-000000000005";
const now = new Date().toISOString(),
  today = now.slice(0, 10);
const profiles = [
  { id: T, role: "teacher", status: "active", full_name: "Teacher" },
  { id: A, role: "admin", status: "active", full_name: "Admin" },
  { id: S, role: "student", status: "active", full_name: "Student" },
  { id: N, role: "student", status: "active", full_name: "New Student" },
  { id: O, role: "teacher", status: "active", full_name: "Other Teacher" },
];
let actor = profiles[0],
  state = emptyState(),
  handler,
  commits = 0;
let auditAccount = false;
let protectedFinishIds = [];
const query = (table) => {
  const filters = [];
  let columns = "*";
  const builder = {
    select(value = "*") {
      columns = value;
      return this;
    },
    order() {
      return this;
    },
    limit() {
      return this;
    },
    eq(key, value) {
      filters.push((p) => p[key] === value);
      return this;
    },
    in(key, values) {
      filters.push((p) => values.includes(p[key]));
      return this;
    },
    ilike(key, value) {
      filters.push((p) => p[key].toLowerCase().includes(value.slice(1, -1).toLowerCase()));
      return this;
    },
    rows() {
      const rows = table === "profiles" ? profiles.filter((p) => filters.every((f) => f(p))) : [];
      return columns === "*"
        ? rows
        : rows.map((row) =>
            Object.fromEntries(
              columns.split(",").map((column) => [column.trim(), row[column.trim()]]),
            ),
          );
    },
    async single() {
      return { data: this.rows()[0], error: null };
    },
    async range(from, to) {
      return { data: this.rows().slice(from, to + 1), error: null };
    },
    then(done, fail) {
      return Promise.resolve({ data: this.rows(), error: null }).then(done, fail);
    },
  };
  return builder;
};
globalThis.__teacherCreateClient = () => ({
  auth: {
    async getUser() {
      return {
        data: { user: { id: actor.id, app_metadata: { lighthouse_audit: auditAccount } } },
        error: null,
      };
    },
  },
  from: query,
  async rpc(name, args) {
    if (name === "course_finish_protected_lessons")
      return { data: protectedFinishIds, error: null };
    if (name === "course_platform_snapshot") return { data: structuredClone(state), error: null };
    if (name === "course_portal_identities")
      return { data: Object.fromEntries(args.p_ids.map((id) => [id, id])), error: null };
    assert.equal(name, "course_platform_commit");
    assert.equal(args.p_expected, state.revision);
    assert.equal(args.p_actor, actor.id);
    state = args.p_state;
    commits++;
    return { data: state.revision, error: null };
  },
});
globalThis.Deno = {
  env: {
    get(key) {
      return {
        SUPABASE_URL: "https://example.invalid",
        SUPABASE_ANON_KEY: "test-anon",
        SUPABASE_SERVICE_ROLE_KEY: "test-service",
      }[key];
    },
  },
  serve(callback) {
    handler = callback;
  },
};
const folder = mkdtempSync(join(tmpdir(), "aura-teacher-edge-"));
const sourcePath = resolve(
  process.env.AURA_COURSE_SOURCE_ROOT || ".",
  "supabase/functions/course-platform/index.ts",
);
let source = readFileSync(sourcePath, "utf8")
  .replace(
    /import \{ createClient \} from "npm:[^"]+";/,
    "const createClient = globalThis.__teacherCreateClient;",
  )
  .replace(
    /from "(\.{1,2}\/[^\"]+)"/g,
    (_, path) => `from "${pathToFileURL(resolve(dirname(sourcePath), path)).href}"`,
  );
try {
  const file = join(folder, "handler.mjs");
  writeFileSync(
    file,
    ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  );
  await import(pathToFileURL(file).href);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
assert.equal(typeof handler, "function");
const call = async (body, headers = { Authorization: "Bearer synthetic" }) => {
  const result = await handler(
    new Request("https://example.invalid/course-platform", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
  return { status: result.status, data: await result.json() };
};
const command = (type, courseId, data) => ({
  id: crypto.randomUUID(),
  type,
  courseId,
  data,
  reason: "Backend permission check",
});
function draft(id, teacherId = T) {
  const d = newCohortSetup("UTC", now);
  Object.assign(d, {
    id,
    name: id,
    languageCode: "ENG",
    start: addDays(today, 2),
    end: addDays(today, 40),
    amount: "100",
    dueDays: "3",
  });
  d.timetables[0] = {
    ...d.timetables[0],
    subject: "Speaking",
    days: [1, 4],
    teachers: [teacherId],
  };
  d.students = [setupStudent({ id: S, name: "Student" }, now)];
  d.students[0].amount = "80";
  d.students[0].paid = "150";
  d.students[0].paymentDate = today;
  d.students[0].reference = "INITIAL-1";
  d.rates[teacherId] = { amount: "50", currency: "AED", basis: "hour" };
  return d;
}
async function allowed(next) {
  const checked = await call({ action: "preview", commands: next });
  assert.equal(checked.status, 200, JSON.stringify(checked.data));
  const saved = await call({
    action: "apply",
    commands: next,
    token: checked.data.token,
    acknowledgeIssues: true,
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  return { checked: checked.data, saved: saved.data };
}

test("audit accounts can read dashboards and preview, but cannot mutate courses", async () => {
  const before = structuredClone(state);
  const beforeCommits = commits;
  auditAccount = true;
  try {
    for (actor of [profiles[0], profiles[1], profiles[2]]) {
      assert.equal((await call({ action: "load" })).status, 200);
      for (const action of ["apply", "attendance", "draft", "erase", "future-mutation"]) {
        const result = await call({ action, lighthouse_audit: false });
        assert.equal(result.status, 403);
        assert.equal(result.data.error, "Audit accounts are read-only");
      }
    }
    for (actor of [profiles[0], profiles[1]]) {
      const commands = buildCohortSetupCommands(draft("audit-preview"), now, T);
      const result = await call({ action: "preview", commands });
      assert.equal(result.status, 200, JSON.stringify(result.data));
      assert.ok(result.data.token);
    }
    assert.equal(commits, beforeCommits);
    assert.deepEqual(state, before);
  } finally {
    auditAccount = false;
  }
});

test("identical payment commands pass admin and teacher Edge preview, apply, and retry", async () => {
  const baseline = execute(
    emptyState(),
    buildCohortSetupCommands(draft("payment-parity"), now, T),
    { id: A, role: "admin", active: true },
    now,
    0,
  );
  const cohort = baseline.courses[0];
  for (const profile of [profiles[0], profiles[1]]) {
    actor = profile;
    state = structuredClone(baseline);
    commits = 0;
    const receipt = paymentCommand(
      "same-receipt",
      cohort,
      { studentId: S, amount: "25.50", currency: " cny ", date: today, reference: "  PARITY-1  " },
      today,
    );
    const first = await allowed([receipt]);
    assert.equal(commits, 1);
    assert.equal(state.events.find((event) => event.id === receipt.id).amount, 2550);
    assert.equal(state.events.find((event) => event.id === receipt.id).currency, "CNY");
    assert.equal(state.audit.find((entry) => entry.id === receipt.id).actor, profile.id);
    const retry = await call({
      action: "apply",
      commands: [receipt],
      token: first.checked.token,
      acknowledgeIssues: true,
    });
    assert.equal(retry.status, 200, JSON.stringify(retry.data));
    assert.equal(commits, 1, "A retry never commits the receipt twice");
    assert.equal(state.events.filter((event) => event.id === receipt.id).length, 1);
  }
});

test("Edge handler permits initial setup and direct receipts while blocking other financial adjustments", async () => {
  actor = profiles[0];
  state = emptyState();
  commits = 0;
  const next = buildCohortSetupCommands(draft("new"), now, T);
  const { checked, saved } = await allowed(next);
  assert.ok(checked.after.length > 0, "Initial payments receive a financial review");
  assert.ok(checked.after.every((a) => a.courseId === "new"));
  assert.equal(state.terms.length, 2);
  assert.equal(state.events.length, 1);
  assert.equal(state.rates.length, 1);
  assert.deepEqual(saved.state.terms, []);
  assert.equal(saved.state.events.length, 1);
  assert.deepEqual(saved.balances, []);
  assert.ok(saved.studentBilling.length > 0, "Teacher saves return billing summaries");
  assert.ok(saved.studentBilling.every((row) => row.courseId === "new"));
  assert.ok(saved.studentBilling.every((row) => !("coverage" in row) && !("received" in row)));
  const loaded = await call({ action: "load" });
  assert.equal(loaded.status, 200);
  assert.deepEqual(loaded.data.studentBilling, saved.studentBilling);
  for (const type of ["tuition.set", "rate.set"]) {
    const previous = next.find((c) => c.type === type);
    const result = await call({
      action: "preview",
      commands: [{ ...previous, id: crypto.randomUUID() }],
    });
    assert.ok(result.status >= 400, `${type} must be denied after creation`);
  }
  for (const type of [
    "receipt.status",
    "receipt.reverse",
    "obligation.adjust",
    "earning.pay",
    "earning.adjust",
    "course.managers",
  ]) {
    const result = await call({ action: "preview", commands: [command(type, "new", {})] });
    assert.ok(result.status >= 400, `${type} must remain admin-only`);
  }
  await allowed(next);
  assert.equal(commits, 1, "A lost-response retry cannot duplicate payments");
  const receipt = next.find((c) => c.type === "receipt.record");
  await allowed([{ ...receipt, id: crypto.randomUUID() }]);
  assert.equal(state.events.length, 2, "Teacher records a later direct receipt");
});

test("Edge handler permits all teacher management actions and rejects unrelated cohorts", async () => {
  assert.deepEqual(state.courses.find((c) => c.id === "new").managerIds, [T]);
  const course = state.courses.find((c) => c.id === "new");
  await allowed([
    command("course.edit", "new", { name: "Renamed", level: "B2", color: "#74a9d8" }),
  ]);
  const p = state.plans.find((p) => p.courseId === "new");
  await allowed([
    command("plan.set", "new", {
      series: p.series,
      subjectId: p.subjectId,
      from: p.from,
      until: p.until,
      days: p.days,
      time: "18:30",
      minutes: p.minutes,
      every: p.every,
      anchor: p.anchor,
      timezone: p.timezone,
      teachers: p.teachers,
      resourceId: p.resourceId,
    }),
  ]);
  await allowed([
    command("enrollment.set", "new", {
      studentId: N,
      from: course.start,
      until: addDays(course.end, 1),
    }),
  ]);
  const e = state.enrollments.find((e) => e.studentId === N);
  await allowed([command("enrollment.end", "new", { id: e.id, until: addDays(course.start, 15) })]);
  const d = draft("draft");
  d.status = "draft";
  await allowed(buildCohortSetupCommands(d, now, T));
  await allowed([command("course.status", "draft", { status: "active" })]);
  const denied = await call({
    action: "preview",
    commands: [command("course.edit", "unknown", { name: "Denied" })],
  });
  assert.ok(denied.status >= 400);
  assert.equal((await call({ action: "students", courseId: "new", query: "New" })).status, 200);
  assert.ok((await call({ action: "students", courseId: "unknown", query: "New" })).status >= 400);
  assert.equal((await call({ action: "erase", courseId: "new", commands: [] })).status, 403);
  assert.equal((await call({ action: "draft", id: "admin-draft", commands: [] })).status, 403);
});

test("Edge handler separates teaching from explicit management and permits assigned lesson actions", async () => {
  const teachingDraft = draft("teaching-only");
  teachingDraft.end = "";
  teachingDraft.timetables[0].time = "11:00";
  const seed = buildCohortSetupCommands(teachingDraft, now);
  state = execute(state, seed, { id: A, role: "admin", active: true }, now, state.revision);
  let response = await call({
    action: "preview",
    commands: [command("course.edit", "teaching-only", { name: "Denied" })],
  });
  assert.ok(response.status >= 400);
  const l = state.sessions.find((l) => l.courseId === "teaching-only" && l.status === "planned");
  for (const [type, data] of [
    ["session.attendance", { id: l.id, studentId: S, status: "late" }],
    ["session.cancel", { id: l.id }],
    ["session.cancel_replace", { id: l.id }],
    ["session.reschedule", { id: l.id, date: addDays(l.date, 1), time: "09:00" }],
  ]) {
    response = await call({ action: "preview", commands: [command(type, "teaching-only", data)] });
    assert.equal(response.status, 200, `${type}: ${JSON.stringify(response.data)}`);
  }
  actor = profiles[1];
  await allowed([command("course.managers", "teaching-only", { teacherIds: [T, O] })]);
  actor = profiles[0];
  await allowed([command("course.edit", "teaching-only", { name: "Managed cohort" })]);
  actor = profiles[4];
  const snapshot = await call({ action: "load" });
  assert.equal(snapshot.status, 200);
  assert.ok(snapshot.data.state.courses.some((c) => c.id === "teaching-only"));
  assert.ok(snapshot.data.studentBilling.length > 0);
  assert.ok(
    snapshot.data.studentBilling.every((row) => row.courseId === "teaching-only"),
    "A manager without teaching assignments sees only their managed cohort billing",
  );
  assert.equal(
    snapshot.data.state.sessions.some((l) => l.courseId === "teaching-only"),
    false,
    "Management does not grant lesson teaching",
  );
  await allowed([command("course.edit", "teaching-only", { level: "C1" })]);
  const result = await call({
    action: "preview",
    commands: [command("session.cancel", "teaching-only", { id: l.id })],
  });
  assert.ok(result.status >= 400);
  actor = profiles[1];
  await allowed([command("course.managers", "teaching-only", { teacherIds: [] })]);
  actor = profiles[0];
  response = await call({
    action: "preview",
    commands: [command("course.edit", "teaching-only", { name: "Denied" })],
  });
  assert.ok(response.status >= 400);
  assert.equal(
    (
      await call({
        action: "preview",
        commands: [command("session.cancel", "teaching-only", { id: l.id })],
      })
    ).status,
    200,
  );
});

test("Edge handler denies inactive, student, and anonymous callers", async () => {
  const next = [command("course.edit", "new", { name: "Denied" })];
  actor = profiles[0];
  actor.status = "paused";
  assert.equal((await call({ action: "preview", commands: next })).status, 403);
  actor.status = "active";
  actor = profiles[2];
  assert.equal((await call({ action: "preview", commands: next })).status, 403);
  assert.equal((await call({ action: "preview", commands: next }, {})).status, 401);
});

test("teacher Edge preview and apply accept reviewed backdated cohort setup", async () => {
  actor = profiles[0];
  state = emptyState();
  const d = draft("historical-teacher");
  d.start = addDays(today, -14);
  const commands = buildCohortSetupCommands(d, now, T);
  await allowed(commands);
  assert.ok(state.sessions.some((lesson) => lesson.startsAt < now));
  assert.ok(state.obligations.some((charge) => charge.date < today));
  const applied = structuredClone(state);
  await allowed(commands);
  assert.deepEqual(state, applied);
  for (const original of commands.filter((c) => c.data.historical)) {
    const denied = await call({
      action: "preview",
      commands: [{ ...original, id: `later-${original.id}` }],
    });
    assert.ok(denied.status >= 400, `${original.type} cannot backdate an existing cohort`);
  }
});

test("staff cohort snapshots expose inactive status without dropping history or expanding teacher scope", async () => {
  const previousState = state;
  const previousActor = actor;
  const student = profiles.find((profile) => profile.id === S);
  const previousStatus = student.status;
  try {
    state = execute(
      emptyState(),
      buildCohortSetupCommands(draft("inactive-history"), now, T),
      { id: A, role: "admin", active: true },
      now,
      0,
    );
    student.status = "paused";
    const previousCommits = commits;
    for (actor of [profiles[0], profiles[1]]) {
      const result = await call({ action: "load" });
      assert.equal(result.status, 200);
      assert.equal(result.data.people.find((person) => person.id === S)?.status, "paused");
      assert.ok(result.data.state.enrollments.some((enrollment) => enrollment.studentId === S));
      if (actor.role === "teacher")
        assert.ok(
          !result.data.people.some((person) => person.id === N),
          "Unrelated students remain outside teacher scope",
        );
      else
        assert.ok(
          result.data.balances.some((account) => account.studentId === S),
          "Inactive students retain their billing accounts",
        );
    }
    assert.equal(commits, previousCommits);
  } finally {
    state = previousState;
    actor = previousActor;
    student.status = previousStatus;
  }
});

test("admin finish cancels upcoming lessons, blocks awaiting confirmation and reviews recoverable deprecation", async () => {
  actor = profiles[1];
  const d = draft("finish-edge");
  const seeded = buildCohortSetupCommands(d, now, T);
  state = execute(emptyState(), seeded, { id: A, role: "admin", active: true }, now, 0);
  const finish = command("course.status", d.id, { status: "finished" });
  protectedFinishIds = [];
  const upcoming = await call({ action: "preview", commands: [finish] });
  assert.equal(upcoming.status, 200, JSON.stringify(upcoming.data));
  assert.ok(upcoming.data.deprecatedLessons.length > 0);
  for (const c of state.courses) {
    c.start = addDays(c.start, -40);
    c.end = addDays(c.end, -40);
  }
  for (const row of [...state.plans, ...state.enrollments, ...state.terms, ...state.rates]) {
    row.from = addDays(row.from, -40);
    if (row.until) row.until = addDays(row.until, -40);
    if (row.anchor) row.anchor = addDays(row.anchor, -40);
  }
  for (const lesson of state.sessions) {
    lesson.date = addDays(lesson.date, -40);
    lesson.startsAt = new Date(Date.parse(lesson.startsAt) - 40 * 86400000).toISOString();
  }
  const blocked = await call({ action: "preview", commands: [finish] });
  assert.equal(blocked.status, 400);
  assert.match(blocked.data.error, /awaiting confirmation/);
  for (const lesson of state.sessions) lesson.status = "cancelled";
  const checked = await call({ action: "preview", commands: [finish] });
  assert.equal(checked.status, 200, JSON.stringify(checked.data));
  assert.ok(checked.data.deprecatedLessons.length > 0);
  const previousCommits = commits;
  protectedFinishIds = [state.sessions[0].id];
  const stale = await call({
    action: "apply",
    commands: [finish],
    token: checked.data.token,
    acknowledgeIssues: true,
  });
  // New learning evidence changes the reviewed deprecation set.
  assert.equal(stale.status, 409, JSON.stringify(stale.data));
  assert.equal(commits, previousCommits);
  protectedFinishIds = [];
  const result = await allowed([finish]);
  assert.equal(result.saved.state.sessions.length, 0);
  assert.equal(state.events.length, 1, "Finishing does not delete the initial receipt");
  const replay = await call({ action: "apply", commands: [finish], token: checked.data.token });
  assert.equal(replay.status, 200);
  protectedFinishIds = [];
});

test("startup defers finished and archived payloads; history restores the same role-authorized data", async () => {
  const original = structuredClone(state);
  const originalActor = actor;
  try {
    state = execute(
      emptyState(),
      buildCohortSetupCommands(draft("scope-test"), now, T),
      { id: T, role: "teacher", active: true },
      now,
      0,
    );
    state = execute(
      state,
      buildCohortSetupCommands(draft("scope-current"), now, T),
      { id: T, role: "teacher", active: true },
      now,
      state.revision,
    );
    const scopedCourseIds = new Set(["scope-test"]);
    state.courses.find((c) => scopedCourseIds.has(c.id)).status = "finished";
    for (actor of [profiles[0], profiles[1], profiles[2]]) {
      const history = await call({ action: "load", scope: "history" });
      const startup = await call({ action: "load", scope: "current" });
      assert.equal(history.status, 200);
      assert.equal(startup.status, 200);
      assert.deepEqual(startup.data.state.courses, history.data.state.courses);
      for (const key of ["sessions", "plans", "terms", "obligations", "rates", "earnings"]) {
        assert.deepEqual(
          startup.data.state[key],
          history.data.state[key].filter((row) => !scopedCourseIds.has(row.courseId)),
        );
      }
      assert.equal(startup.data.state.audit.length, 0);
      assert.equal(startup.data.state.outbox.length, 0);
      assert.deepEqual(
        startup.data.balances,
        history.data.balances.filter((row) => !scopedCourseIds.has(row.courseId)),
        "current totals keep the complete shared-wallet allocation",
      );
      assert.deepEqual(
        startup.data.studentBilling,
        history.data.studentBilling.filter((row) => !scopedCourseIds.has(row.courseId)),
      );
      assert.deepEqual(
        startup.data.deferredCourseIds.sort(),
        history.data.state.courses
          .filter((c) => scopedCourseIds.has(c.id))
          .map((c) => c.id)
          .sort(),
      );
      const repeated = await call({ action: "load", scope: "history" });
      assert.deepEqual(repeated.data.state, history.data.state);
      assert.deepEqual(repeated.data.balances, history.data.balances);
    }
    assert.ok(state.sessions.length > 0, "scoped reads never clean canonical storage");
  } finally {
    state = original;
    actor = originalActor;
  }
});

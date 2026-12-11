import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyState, execute, balances, type Command, type State } from "./domain.ts";
import { filterCourseState } from "./access.ts";
import { teacherCanManage } from "./teacher-access.ts";
import { buildCohortSetupCommands, newCohortSetup, setupStudent } from "./cohort-setup.ts";

const now = "2026-10-12T08:00:00.000Z";
const teacher = { id: "teacher", role: "teacher", active: true };
const admin = { id: "admin", role: "admin", active: true };
let n = 0;
const command = (type: string, data: Command["data"], courseId = "cohort"): Command => ({
  id: `teacher-test-${++n}`,
  type,
  courseId,
  data,
  reason: "Manage cohort",
});
function setup() {
  const draft = newCohortSetup("UTC", now);
  draft.id = "cohort";
  draft.name = "Teacher cohort";
  draft.languageCode = "ENG";
  draft.amount = "100";
  draft.start = "2026-10-13";
  draft.end = "2026-11-13";
  draft.timetables[0] = {
    ...draft.timetables[0],
    id: "speaking",
    subject: "Speaking",
    days: [2],
    teachers: ["other"],
  };
  draft.students = [setupStudent({ id: "student", name: "Student" }, now)];
  return draft;
}
function fixture(actor = teacher): State {
  return execute(emptyState(), buildCohortSetupCommands(setup(), now, "teacher"), actor, now, 0);
}
const save = (state: State, next: Command[], actor = teacher) =>
  execute(state, next, actor, now, state.revision);
const managedFixture = () => fixture();

test("teacher setup assigns self and saves initial tuition in the creation batch", () => {
  const commands = buildCohortSetupCommands(setup(), now, teacher.id);
  assert.deepEqual(
    [...new Set(commands.map((c) => c.type))],
    [
      "course.create",
      "course.edit",
      "plan.set",
      "tuition.set",
      "enrollment.set",
      "rate.set",
      "course.status",
    ],
  );
  assert.deepEqual(commands.find((c) => c.type === "plan.set")!.data.teachers, [teacher.id]);
  const state = fixture();
  assert.equal(state.courses[0].createdBy, teacher.id);
  assert.equal(state.courses[0].status, "active");
  assert.equal(state.enrollments.length, 1);
  assert.equal(state.terms.length, 1);
  assert.equal(state.events.length, 0);
  assert.equal(state.rates.length, 1);
  assert.equal(state.rates[0].basis, "share");
  assert.equal(state.rates[0].amount, 10000);
  assert.deepEqual(state.courses[0].managerIds, [teacher.id]);
  assert.equal(teacherCanManage(state, teacher.id, "cohort", now), true);
  assert.equal(teacherCanManage(state, "other", "cohort", now), false);
});

test("teacher backdated creation includes historical lessons and protects later edits and closed periods", () => {
  const draft = setup();
  draft.start = "2026-09-22";
  const commands = buildCohortSetupCommands(draft, now, teacher.id);
  const state = save(emptyState(), commands);
  assert.ok(state.sessions.some((lesson) => lesson.startsAt < now));
  assert.ok(state.obligations.some((charge) => charge.date < now.slice(0, 10)));
  assert.deepEqual(save(state, commands), state);
  for (const original of commands.filter((c) => c.data.historical)) {
    assert.throws(
      () => save(state, [{ ...original, id: `later-${original.id}` }]),
      /administrator/,
    );
    assert.throws(
      () =>
        save(
          emptyState(),
          commands.map((c) =>
            c === original ? { ...c, data: { ...c.data, historical: false } } : c,
          ),
        ),
      /administrator/,
    );
  }
  const closed = emptyState();
  closed.closedThrough = "2026-09-30";
  assert.throws(() => save(closed, commands), /period is closed/i);
});

test("teacher creation retries are idempotent and another teacher cannot replay them", () => {
  const next = buildCohortSetupCommands(setup(), now, teacher.id);
  const state = save(emptyState(), next);
  assert.deepEqual(save(state, next), state);
  assert.throws(() => save(state, next, { ...teacher, id: "other" }), /another account/);
});

test("teacher creator automatically manages a draft and an admin can revoke that assignment", () => {
  const draft = setup();
  draft.status = "draft";
  draft.timetables = [];
  draft.students = [];
  const state = save(emptyState(), buildCohortSetupCommands(draft, now, teacher.id));
  assert.equal(state.sessions.length, 0);
  assert.equal(filterCourseState(state, teacher.id, "teacher").courses.length, 1);
  assert.equal(filterCourseState(state, "other", "teacher").courses.length, 0);
  assert.deepEqual(state.courses[0].managerIds, [teacher.id]);
  assert.equal(
    save(state, [command("course.status", { status: "active" })]).courses[0].status,
    "active",
  );
  const revoked = save(state, [command("course.managers", { teacherIds: [] })], admin);
  assert.throws(() => save(revoked, [command("course.edit", { name: "Denied" })]), /administrator/);
});

test("teaching does not grant management; only an explicit admin assignment does", () => {
  const teaching = fixture(admin);
  assert.deepEqual(teaching.courses[0].managerIds, []);
  assert.equal(teacherCanManage(teaching, teacher.id, "cohort"), false);
  assert.throws(
    () => save(teaching, [command("course.edit", { name: "Denied" })]),
    /administrator/,
  );
  assert.equal(filterCourseState(teaching, teacher.id, "teacher").sessions.length > 0, true);
  const managed = save(teaching, [command("course.managers", { teacherIds: [teacher.id] })], admin);
  assert.equal(teacherCanManage(managed, teacher.id, "cohort"), true);
  assert.equal(
    save(managed, [command("course.edit", { name: "Renamed" })]).courses[0].name,
    "Renamed",
  );
  const revoked = save(managed, [command("course.managers", { teacherIds: [] })], admin);
  assert.throws(() => save(revoked, [command("course.edit", { name: "Denied" })]), /administrator/);
  assert.equal(filterCourseState(revoked, teacher.id, "teacher").sessions.length > 0, true);
  assert.throws(
    () => save(teaching, [command("course.managers", { teacherIds: [teacher.id] })]),
    /administrator/,
  );
});

test("admin can assign management without assigning teaching", () => {
  const state = fixture(admin);
  const managed = save(state, [command("course.managers", { teacherIds: ["other"] })], admin);
  assert.equal(teacherCanManage(managed, "other", "cohort"), true);
  const safe = filterCourseState(managed, "other", "teacher");
  assert.equal(safe.courses.length, 1);
  assert.equal(safe.sessions.length, 0);
  assert.equal(safe.plans.length, 1);
  assert.equal(
    save(managed, [command("course.edit", { name: "Managed" })], { ...teacher, id: "other" })
      .courses[0].name,
    "Managed",
  );
});

test("unrelated, paused, and student accounts cannot manage a cohort", () => {
  const state = fixture();
  const next = [command("course.edit", { name: "Denied" })];
  for (const actor of [
    { ...teacher, id: "other" },
    { ...teacher, active: false },
    { ...teacher, role: "student" },
  ])
    assert.throws(() => save(state, next, actor), /administrator/);
});

test("teachers cannot alter finances, staff, provenance, dates, language, or lifecycle", () => {
  const state = fixture();
  for (const [type, data] of [
    ["tuition.set", { amount: 0 }],
    ["rate.set", { amount: 100 }],
    ["receipt.record", { amount: 100 }],
    ["course.edit", { createdBy: "other" }],
    ["course.edit", { start: "2026-01-01" }],
    ["course.edit", { dueDays: 100 }],
    ["course.edit", { languageCode: "ru" }],
    ["course.status", { status: "archived" }],
    ["course.status", { status: "draft" }],
    ["enrollment.set", { studentId: "student", from: "2026-10-13", id: state.enrollments[0].id }],
  ] as [string, Command["data"]][])
    assert.throws(() => save(state, [command(type, data)]), /administrator/);
  const draft = setup();
  const next = buildCohortSetupCommands(draft, now, teacher.id);
  next[0].data.createdBy = "other";
  assert.throws(() => save(emptyState(), next), /administrator/);
});

test("teacher timetable edits preserve all assigned teachers, subject and resource", () => {
  const state = managedFixture();
  state.plans[0].teachers.push("co-teacher");
  state.plans[0].resourceId = "room";
  const plan = state.plans[0];
  const data = {
    series: plan.series,
    subjectId: plan.subjectId,
    from: "2026-10-13",
    days: [2],
    time: "18:00",
    minutes: 60,
    timezone: "UTC",
    teachers: plan.teachers,
    resourceId: "room",
  };
  assert.equal(save(state, [command("plan.set", data)]).plans[0].time, "18:00");
  for (const changes of [
    { teachers: [teacher.id] },
    { teachers: ["other"] },
    { resourceId: null },
    { subjectId: "new" },
    { historical: true },
  ])
    assert.throws(
      () => save(state, [command("plan.set", { ...data, ...changes })]),
      /administrator/,
    );
  const unrelated = structuredClone(state);
  unrelated.plans[0].courseId = "other";
  assert.throws(() => save(unrelated, [command("plan.set", data)]), /administrator/);
});

test("expired assignments do not grant cohort management through historical lessons", () => {
  const state = fixture(admin);
  state.plans[0].until = "2026-10-10";
  for (const l of state.sessions) {
    l.startsAt = "2026-10-01T17:00:00.000Z";
    l.date = "2026-10-01";
  }
  assert.equal(teacherCanManage(state, teacher.id, "cohort", now), false);
  assert.throws(() => save(state, [command("course.edit", { name: "Denied" })]), /administrator/);
});

test("ending enrollment preserves past membership and does not rewrite financial history", () => {
  const state = managedFixture();
  const result = save(state, [
    command("enrollment.end", { id: state.enrollments[0].id, until: "2026-10-21" }),
  ]);
  assert.equal(result.enrollments[0].from, state.enrollments[0].from);
  assert.equal(result.enrollments[0].until, "2026-10-21");
  assert.deepEqual(result.events, state.events);
  assert.throws(
    () =>
      save(state, [
        command("enrollment.end", { id: state.enrollments[0].id, until: "2026-10-01" }),
      ]),
    /historical correction/,
  );
});

test("teacher snapshots never expose student money, other teacher plans or private audit history", () => {
  const state = fixture();
  const safe = filterCourseState(state, teacher.id, "teacher");
  for (const key of ["terms", "obligations", "events", "rates", "audit", "drafts"] as const)
    assert.deepEqual(safe[key], []);
  assert.equal(
    safe.plans.every((p) => p.teachers.includes(teacher.id)),
    true,
  );
});

test("teachers cannot resume an admin-paused timetable or turn a temporary assignment into permanent staffing", () => {
  const state = fixture();
  const plan = state.plans[0];
  const data = {
    series: plan.series,
    subjectId: plan.subjectId,
    from: "2026-10-13",
    days: [2],
    time: "18:00",
    minutes: 60,
    teachers: plan.teachers,
  };
  state.plans[0].paused = true;
  assert.throws(() => save(state, [command("plan.set", data)]), /administrator/);
  state.plans[0].paused = false;
  state.plans[0].temporary = true;
  assert.throws(() => save(state, [command("plan.set", data)]), /administrator/);
});

test("initial tuition, discounted student price, receipts and teacher rates are permitted only on new cohorts", () => {
  const draft = setup();
  draft.dueDays = "7";
  draft.payExcusedStudents = true;
  draft.students[0].amount = "80";
  draft.students[0].paid = "150";
  draft.students[0].paymentDate = now.slice(0, 10);
  draft.students[0].reference = "START-1";
  draft.rates = { teacher: { amount: "50", currency: "AED", basis: "hour" } };
  const commands = buildCohortSetupCommands(draft, now, teacher.id);
  const created = save(emptyState(), commands);
  assert.equal(created.terms.length, 2);
  assert.equal(created.events[0].amount, 15000);
  assert.equal(created.rates[0].amount, 10000);
  assert.equal(created.rates[0].basis, "share");
  assert.ok(created.earnings.every((earning) => earning.amount === 8000));
  assert.equal(created.courses[0].dueDays, 7);
  assert.equal(created.courses[0].payExcusedStudents, true);
  assert.deepEqual(save(created, commands), created);
  for (const type of ["tuition.set", "rate.set"]) {
    const original = commands.find((c) => c.type === type)!;
    assert.throws(() => save(created, [{ ...original, id: `adjust-${type}` }]), /administrator/);
    const allowed = save(created, [{ ...original, id: `admin-adjust-${type}` }], admin);
    assert.equal(allowed.revision, created.revision + 1);
  }
  const mixed = [
    ...buildCohortSetupCommands({ ...draft, id: "new-cohort" }, now, teacher.id),
    { ...commands.find((c) => c.type === "tuition.set")!, id: "old-course-adjust" },
  ];
  assert.throws(() => save(created, mixed), /administrator/);
  const forged = buildCohortSetupCommands(draft, now, teacher.id);
  forged[0].data.managerIds = [teacher.id];
  assert.throws(() => save(emptyState(), forged), /administrator/);
});

test("teachers record settled direct receipts with audit attribution and idempotent retries", () => {
  const state = fixture(admin);
  const receipt = command("receipt.record", {
    studentId: "student",
    amount: 15000,
    currency: "AED",
    date: now.slice(0, 10),
    reference: "Cash received",
    status: "settled",
  });
  const paid = save(state, [receipt]);
  assert.equal(paid.events[0].amount, 15000);
  assert.equal(balances(paid, now).find((a) => a.studentId === "student")!.received, 15000);
  assert.equal(paid.audit.at(-1)!.actor, teacher.id);
  assert.deepEqual(save(paid, [receipt]), paid);
  assert.equal(filterCourseState(paid, teacher.id, "teacher").events.length, 1);
  assert.deepEqual(filterCourseState(paid, "other", "teacher").events, []);
  for (const changes of [
    { studentId: "unrelated" },
    { status: "pending" },
    { reference: " " },
    { legs: [] },
    { amount: -1 },
    { date: "2027-01-01" },
  ])
    assert.throws(() =>
      save(state, [{ ...receipt, id: crypto.randomUUID(), data: { ...receipt.data, ...changes } }]),
    );
  assert.throws(() => save(state, [receipt], { ...teacher, id: "other" }));
  assert.throws(() => save(state, [receipt], { ...teacher, active: false }));
  const archived = structuredClone(state);
  archived.courses[0].status = "archived";
  assert.throws(() => save(archived, [receipt]));
  for (const type of [
    "receipt.refund",
    "receipt.reverse",
    "receipt.status",
    "tuition.set",
    "rate.set",
  ])
    assert.throws(() => save(paid, [command(type, { id: receipt.id })]));
});

test("recording a payment never grants cohort management and admin assignment controls editing", () => {
  const state = fixture(admin);
  const receipt = command("receipt.record", {
    studentId: "student",
    amount: 1000,
    currency: "AED",
    date: now.slice(0, 10),
    reference: "Direct receipt",
    status: "settled",
  });
  const paid = save(state, [receipt]);
  assert.equal(teacherCanManage(paid, teacher.id, "cohort"), false);
  assert.deepEqual(paid.courses[0].managerIds, []);
  const plan = paid.plans[0];
  const edits = [
    command("course.edit", { name: "Cannot edit" }),
    command("course.managers", { teacherIds: [teacher.id] }),
    command("enrollment.set", { studentId: "new-student", from: "2026-10-13" }),
    command("enrollment.end", { id: paid.enrollments[0].id, until: "2026-10-20" }),
    command("plan.set", {
      series: plan.series,
      subjectId: plan.subjectId,
      from: plan.from,
      days: [2],
      time: "19:00",
      minutes: 60,
      teachers: plan.teachers,
    }),
  ];
  for (const edit of edits) assert.throws(() => save(paid, [edit]), /administrator/);
  const managed = save(paid, [command("course.managers", { teacherIds: [teacher.id] })], admin);
  assert.equal(save(managed, [edits[0]]).courses[0].name, "Cannot edit");
  const revoked = save(managed, [command("course.managers", { teacherIds: [] })], admin);
  assert.equal(teacherCanManage(revoked, teacher.id, "cohort"), false);
  assert.throws(() => save(revoked, [edits[0]]), /administrator/);
  assert.equal(save(revoked, [{ ...receipt, id: "receipt-after-revocation" }]).events.length, 2);
});

test("managing teachers can change future cohort timezone while non-managers and historical overrides are denied", () => {
  const state = managedFixture();
  // Managed cohort starts in UTC at 17:00 Tuesdays across Oct-Nov 2026 (Europe/Berlin falls back Oct 25).
  const switched = save(state, [
    command("course.timezone", {
      from: "2026-10-13",
      timezone: "Europe/Berlin",
      preserveInstant: true,
      followNewTimezone: true,
    }),
  ]);
  assert.equal(switched.courses[0].timezone, "Europe/Berlin");
  // Oct 20 (CEST): 17:00 UTC -> 19:00 Berlin (17:00Z). Oct 27 (CET): stays 19:00 Berlin (18:00Z).
  const oct20 = switched.sessions.find((l) => l.date === "2026-10-20")!;
  const oct27 = switched.sessions.find((l) => l.date === "2026-10-27")!;
  assert.equal(oct20.startsAt, "2026-10-20T17:00:00.000Z");
  assert.equal(oct27.startsAt, "2026-10-27T18:00:00.000Z");
  assert.equal(oct27.exception, false);

  // Teachers cannot bypass past checks with historical: true.
  assert.throws(
    () =>
      save(state, [
        command("course.timezone", {
          from: "2026-10-01",
          timezone: "Europe/Berlin",
          preserveInstant: true,
          followNewTimezone: true,
          historical: true,
        }),
      ]),
    /administrator/,
  );

  // Non-managing teachers cannot change another cohort's timezone.
  const unmanaged = fixture(admin);
  assert.throws(
    () =>
      save(unmanaged, [
        command("course.timezone", {
          from: "2026-10-13",
          timezone: "Europe/Berlin",
          preserveInstant: true,
          followNewTimezone: true,
        }),
      ]),
    /administrator/,
  );
});

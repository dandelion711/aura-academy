import test from "node:test";
import assert from "node:assert/strict";
import { emptyState, execute, preview } from "./domain.ts";
import {
  buildCohortSetupCommands,
  newCohortSetup,
  newSetupTimetable,
  setupMoney,
  setupStudent,
  validateSetupStep,
  updateCohortSetup,
} from "./cohort-setup.ts";

const now = "2026-10-03T08:00:00.000Z";
const actor = { id: "admin", role: "admin", active: true };
function fixture() {
  const draft = newCohortSetup("Asia/Shanghai", now);
  Object.assign(draft, {
    name: "English B1",
    languageCode: "ENG",
    start: "2026-10-05",
    end: "2026-10-19",
    level: "B1",
    amount: "100.25",
  });
  Object.assign(draft.timetables[0], {
    subject: "Speaking",
    days: [1],
    time: "17:00",
    teachers: ["teacher"],
  });
  draft.timetables.push({
    ...newSetupTimetable(),
    subject: " speaking ",
    days: [3],
    time: "18:00",
    teachers: ["teacher"],
    from: "2026-10-07",
    end: "2026-10-14",
  });
  draft.students = [
    {
      ...setupStudent({ id: "student", name: "Maya" }, now),
      amount: "89.72",
      paid: "150",
      reference: "bank-123",
    },
    { ...setupStudent({ id: "late", name: "Leo" }, now), from: "2026-10-12", amount: "0" },
  ];
  draft.rates.teacher = { amount: "50", currency: "USD", basis: "hour" };
  return draft;
}

test("RUP tuition, teacher rates and receipts survive setup and shared domain validation", () => {
  const draft = fixture();
  draft.currency = "RUP";
  draft.rates.teacher.currency = "RUP";
  const saved = execute(emptyState(), buildCohortSetupCommands(draft, now), actor, now, 0);
  assert.ok(saved.terms.length > 0);
  assert.ok(saved.terms.every((term) => term.currency === "RUP"));
  assert.ok(saved.rates.every((rate) => rate.currency === "RUP"));
  assert.ok(saved.events.length > 0);
  assert.ok(saved.events.every((receipt) => receipt.currency === "RUP"));
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), saved);
});

test("language selection is explicit and survives save, reload and later course edits", () => {
  assert.equal(newCohortSetup("Asia/Shanghai", now).languageCode, "");
  const draft = { ...fixture(), languageCode: "ZHO" };
  const saved = execute(emptyState(), buildCohortSetupCommands(draft, now), actor, now, 0);
  const reloaded = JSON.parse(JSON.stringify(saved));
  assert.equal(reloaded.courses[0].languageCode, "ZHO");
  const change = {
    id: "change-language",
    courseId: draft.id,
    type: "course.edit",
    data: { languageCode: "ENG" },
    reason: "Correct course language",
  };
  assert.equal(
    execute(reloaded, [change], actor, now, saved.revision).courses[0].languageCode,
    "ENG",
  );
  assert.throws(
    () =>
      execute(reloaded, [{ ...change, data: { languageCode: "XYZ" } }], actor, now, saved.revision),
    /course language/,
  );
  assert.equal(reloaded.courses[0].languageCode, "ZHO");
});

test("exact student prices determine charges for every billing basis, including free and inherited tuition", () => {
  for (const basis of ["lesson", "hour", "month", "package", "course"] as const) {
    for (const amount of ["", "89.72", "0"]) {
      const draft = fixture();
      draft.basis = basis;
      draft.students[0].amount = amount;
      const commands = buildCohortSetupCommands(draft, now);
      assert.ok(
        commands.every((c) => c.data.percentOff === undefined && c.data.fixedOff === undefined),
      );
      const saved = execute(emptyState(), commands, actor, now, 0);
      const charges = saved.obligations.filter((o) => o.studentId === "student" && o.active);
      assert.ok(charges.length > 0);
      const expected = setupMoney(amount || draft.amount, draft.currency);
      assert.ok(
        charges.every((o) => o.amount === expected),
        `${basis}: bills the exact entered price`,
      );
      assert.equal(
        saved.terms.find((t) => t.studentId === "student")?.discountedAmount,
        amount ? expected : undefined,
      );
    }
  }
});

test("teacher compensation automatically receives all exact student tuition for every purchase model", () => {
  const teacher = { id: "teacher", role: "teacher", active: true };
  for (const currency of ["AED", "JPY", "KWD"])
    for (const basis of ["lesson", "hour", "month", "package", "course"] as const)
      for (const amount of ["", currency === "JPY" ? "89" : "89.72", "0"]) {
        const draft = fixture();
        Object.assign(draft, {
          currency,
          basis,
          units: "3",
          amount: currency === "JPY" ? "100" : "100.25",
        });
        draft.students[0].amount = amount;
        draft.students[0].paid = "0";
        draft.students.push(setupStudent({ id: "full-price", name: "Ana" }, now));
        // Old saved compensation must neither block creation nor override tuition.
        draft.rates.teacher = { amount: "invalid", currency: "invalid", basis: "hour" };
        validateSetupStep(draft, 3, now, teacher.id);
        const commands = buildCohortSetupCommands(draft, now, teacher.id);
        const saved = execute(emptyState(), commands, teacher, now, 0);
        assert.equal(saved.rates.length, 1);
        assert.equal(saved.rates[0].basis, "share");
        assert.equal(saved.rates[0].amount, 10000);
        assert.equal(saved.rates[0].currency, currency);
        assert.ok(saved.earnings.length > 0);
        assert.equal(
          saved.earnings.reduce((sum, e) => sum + e.amount, 0),
          saved.obligations.filter((o) => o.active).reduce((sum, o) => sum + o.amount, 0),
          `${currency} ${basis} price '${amount}': teacher receives the full student price`,
        );
        assert.deepEqual(saved, preview(emptyState(), commands, teacher, now).next);
        assert.deepEqual(execute(saved, commands, teacher, now, saved.revision), saved);
      }
});

test("automatic compensation follows later student pricing and enrollment changes", () => {
  const draft = fixture();
  draft.students[0].paid = "0";
  const teacher = { id: "teacher", role: "teacher", active: true };
  const saved = execute(
    emptyState(),
    buildCohortSetupCommands(draft, now, teacher.id),
    teacher,
    now,
    0,
  );
  const changed = execute(
    saved,
    [
      {
        id: "change-student-price",
        courseId: draft.id,
        type: "tuition.set",
        reason: "Adjust student discount",
        data: {
          studentId: "student",
          from: draft.start,
          amount: 10025,
          discountedAmount: 7501,
          currency: "AED",
          basis: "lesson",
          units: 1,
        },
      },
      {
        id: "add-student",
        courseId: draft.id,
        type: "enrollment.set",
        reason: "Enroll another student",
        data: { studentId: "new", from: draft.start },
      },
    ],
    actor,
    now,
    saved.revision,
  );
  assert.deepEqual(changed.rates, saved.rates);
  assert.ok(changed.earnings.every((e) => e.amount === 7501 + 10025));
});

test("complete setup saves multiple timetables, enrollment, tuition, receipts and teacher rates in one transaction", () => {
  const draft = fixture();
  const commands = buildCohortSetupCommands(draft, now);
  const reviewed = preview(emptyState(), commands, actor, now);
  const saved = execute(emptyState(), commands, actor, now, 0);
  assert.equal(saved.revision, 1);
  assert.deepEqual(saved, reviewed.next);
  assert.equal(saved.courses[0].status, "active");
  assert.equal(saved.courses[0].subjects.length, 1, "subjects are reused case-insensitively");
  assert.equal(saved.courses[0].level, "B1");
  assert.equal(saved.courses[0].languageCode, "ENG");
  assert.equal(saved.plans.length, 2);
  assert.equal(saved.sessions.length, 5);
  assert.ok(
    saved.sessions.some((s) => s.date === "2026-10-19"),
    "last cohort date is included",
  );
  assert.ok(!saved.sessions.some((s) => s.date === "2026-10-21"));
  assert.equal(saved.enrollments.find((e) => e.studentId === "late")?.from, "2026-10-12");
  assert.equal(saved.enrollments[0].until, "2026-10-20");
  assert.equal(saved.terms.find((t) => t.studentId === "student")?.discountedAmount, 8972);
  assert.equal(
    saved.terms.find((t) => t.studentId === "late")?.discountedAmount,
    0,
    "zero overrides shared tuition",
  );
  assert.equal(saved.events.length, 1);
  assert.equal(saved.events[0].amount, 15000);
  assert.equal(saved.events[0].reference, "bank-123");
  assert.equal(saved.rates[0].currency, "USD");
  assert.equal(saved.rates[0].amount, 5000);
  assert.ok(
    saved.obligations
      .filter((o) => o.studentId === "late")
      .every((o) => o.date >= "2026-10-12" && o.amount === 0),
  );
});

test("stable command IDs make retried saves idempotent without duplicate receipts or cohorts", () => {
  const draft = fixture();
  const commands = buildCohortSetupCommands(draft, now);
  assert.deepEqual(buildCohortSetupCommands(draft, now), commands);
  const saved = execute(emptyState(), commands, actor, now, 0);
  assert.deepEqual(execute(saved, commands, actor, now, saved.revision), saved);
});

test("setup errors cannot partially mutate the original state", () => {
  const commands = buildCohortSetupCommands(fixture(), now);
  const state = emptyState();
  const original = structuredClone(state);
  commands.push({
    id: "bad",
    type: "tuition.set",
    courseId: commands[0].data.id,
    reason: "Invalid price",
    data: { from: "2026-10-05", amount: -1, currency: "AED" },
  });
  assert.throws(() => execute(state, commands, actor, now, 0));
  assert.deepEqual(state, original);
});

test("currencies use exact minor units and reject rounding, negatives and invalid currency codes", () => {
  assert.equal(setupMoney("12.34", "usd"), 1234);
  assert.equal(setupMoney("12", "JPY"), 12);
  assert.equal(setupMoney("12.345", "KWD"), 12345);
  for (const [amount, currency] of [
    ["12.345", "USD"],
    ["12.1", "JPY"],
    ["-1", "USD"],
    ["", "USD"],
    ["Infinity", "USD"],
    ["12", "ZZZ"],
    ["9007199254740992", "USD"],
  ])
    assert.throws(() => setupMoney(amount, currency));
});

test("steps reject invalid dates, duplicate students, invalid timetables and incomplete receipts", () => {
  const original = fixture();
  const rejects = (step: number, changes: Partial<typeof original>) =>
    assert.throws(() => validateSetupStep({ ...original, ...changes }, step, now));
  rejects(0, { name: " " });
  rejects(0, { languageCode: "" });
  rejects(0, { languageCode: "XYZ" });
  rejects(0, { end: "2026-10-04" });
  rejects(0, { start: "2026-02-30" });
  rejects(0, { endRule: "sessions", target: "0" });
  rejects(0, { endRule: "minutes", target: "1.5" });
  rejects(1, { timetables: [{ ...original.timetables[0], days: [] }] });
  rejects(1, { timetables: [{ ...original.timetables[0], end: "2026-10-30" }] });
  rejects(1, { timetables: [{ ...original.timetables[0], every: "1.5" }] });
  rejects(2, { students: [original.students[0], original.students[0]] });
  rejects(2, { students: [{ ...original.students[0], from: "2026-10-30" }] });
  rejects(3, { amount: "" });
  rejects(3, { students: [{ ...original.students[0], reference: " " }] });
  rejects(3, { students: [{ ...original.students[0], amount: "100.26" }] });
  rejects(3, { students: [{ ...original.students[0], paymentDate: "2026-10-04" }] });
});

test("backdated setup reviews and creates past lessons, enrollment, tuition and teacher rates", () => {
  const draft = fixture();
  draft.start = "2026-09-21";
  assert.doesNotThrow(() => validateSetupStep(draft, 0, now));
  const commands = buildCohortSetupCommands(draft, now);
  const historical = commands.filter((c) => c.data.historical === true);
  assert.deepEqual(
    historical.map((c) => c.type).sort(),
    ["enrollment.set", "plan.set", "rate.set", "tuition.set", "tuition.set"].sort(),
  );
  assert.ok(
    commands
      .filter((c) => c.data.from >= "2026-10-03")
      .every((c) => c.data.historical === undefined),
  );
  const reviewed = preview(emptyState(), commands, actor, now);
  assert.ok(reviewed.lessons.some((l) => l.after.date === "2026-09-21"));
  assert.ok(
    reviewed.next.obligations.some((o) => o.date === "2026-09-21" && o.studentId === "student"),
  );
  assert.ok(
    reviewed.next.sessions
      .filter((s) => s.date < "2026-10-03")
      .every((s) => s.status === "planned"),
  );
  const saved = execute(emptyState(), commands, actor, now, 0);
  assert.deepEqual(saved, reviewed.next);
  assert.deepEqual(
    execute(saved, commands, actor, "2026-10-04T08:00:00.000Z", saved.revision),
    saved,
  );
});

test("backdated setup continues to protect closed financial periods", () => {
  const draft = fixture();
  draft.start = "2026-09-21";
  const state = emptyState();
  state.closedThrough = "2026-09-30";
  const original = structuredClone(state);
  assert.throws(
    () => preview(state, buildCohortSetupCommands(draft, now), actor, now),
    /period is closed/i,
  );
  assert.deepEqual(state, original);
});

test("correcting a backdated timetable from its beginning creates the missing past lesson", () => {
  const draft = fixture();
  Object.assign(draft, {
    start: "2026-09-29",
    end: "2027-03-31",
    students: [setupStudent({ id: "student", name: "Maya" }, now)],
  });
  draft.timetables = [
    { ...newSetupTimetable(), subject: "Chinese", days: [1], time: "18:30", teachers: ["teacher"] },
    { ...newSetupTimetable(), subject: "Chinese", days: [5], time: "18:00", teachers: ["teacher"] },
  ];
  let state = execute(emptyState(), buildCohortSetupCommands(draft, now), actor, now, 0);
  const change = (id: string, type: string, data: Record<string, unknown>) => ({
    id,
    type,
    courseId: draft.id,
    reason: "Correct backdated timetable",
    data,
  });
  state = execute(
    state,
    [change("target", "course.edit", { end: null, endRule: "sessions", target: 35 })],
    actor,
    now,
    state.revision,
  );
  const original = state.plans.find((p) => p.series === draft.timetables[0].id)!;
  const friday = state.sessions.find((s) => s.date === "2026-10-02")!;
  const tuesday = { ...original, days: [2], until: null };
  state = execute(
    state,
    [change("future-edit", "plan.set", { ...tuesday, from: "2026-10-03" })],
    actor,
    now,
    state.revision,
  );
  assert.ok(!state.sessions.some((s) => s.date === "2026-09-29"));
  assert.throws(
    () =>
      preview(
        state,
        [change("unreviewed-correction", "plan.set", { ...tuesday, from: draft.start })],
        actor,
        now,
      ),
    /historical correction/i,
  );
  const commands = [
    change("historical-edit", "plan.set", { ...tuesday, from: draft.start, historical: true }),
  ];
  const reviewed = preview(state, commands, actor, now);
  const saved = execute(state, commands, actor, now, state.revision);
  assert.deepEqual(saved, reviewed.next);
  const opening = saved.sessions.find((s) => s.date === "2026-09-29")!;
  assert.equal(opening.startsAt, "2026-09-29T10:30:00.000Z");
  assert.equal(opening.status, "planned");
  assert.deepEqual(
    saved.sessions.find((s) => s.id === friday.id),
    friday,
  );
  assert.equal(saved.sessions.filter((s) => s.status !== "cancelled").length, 35);
  assert.ok(
    saved.obligations.some(
      (o) =>
        o.sessionIds.includes(opening.id) &&
        o.studentId === "student" &&
        o.active &&
        o.amount === 10025,
    ),
  );
  assert.ok(saved.earnings.some((e) => e.sessionId === opening.id && e.amount === 5000));
  assert.deepEqual(execute(saved, commands, actor, now, saved.revision), saved);
  const renewed = execute(
    saved,
    [change("renew-corrected", "renew", {})],
    actor,
    now,
    saved.revision,
  );
  assert.equal(renewed.sessions.filter((s) => s.date === "2026-09-29").length, 1);
});

test("blank timetables can be saved as a draft and explicit free tuition is retained", () => {
  const draft = fixture();
  Object.assign(draft, { status: "draft", timetables: [], students: [], amount: "0" });
  const commands = buildCohortSetupCommands(draft, now);
  const saved = execute(emptyState(), commands, actor, now, 0);
  assert.equal(saved.courses[0].status, "draft");
  assert.equal(saved.terms[0].amount, 0);
  assert.equal(saved.sessions.length, 0);
  draft.status = "active";
  assert.throws(() => buildCohortSetupCommands(draft, now), /timetable/);
});

test("package and monthly setup preserve the engine's purchase models", () => {
  for (const basis of ["month", "package"] as const) {
    const draft = fixture();
    Object.assign(draft, { basis, units: "4" });
    const saved = execute(emptyState(), buildCohortSetupCommands(draft, now), actor, now, 0);
    assert.equal(saved.terms[0].basis, basis);
    assert.equal(saved.terms[0].units, basis === "package" ? 4 : 1);
    assert.ok(saved.obligations.length > 0);
  }
});

test("guided setup applies lesson and minute targets, end cutoffs and excused-pay policy", () => {
  for (const [endRule, target, count, finalMinutes] of [
    ["sessions", "35", 35, 60],
    ["minutes", "135", 3, 15],
  ] as const) {
    const draft = fixture();
    Object.assign(draft, {
      start: "2026-09-29",
      end: "",
      endRule,
      target,
      payExcusedStudents: true,
    });
    draft.timetables = [
      {
        ...newSetupTimetable(),
        subject: "Chinese",
        days: [2],
        time: "18:30",
        teachers: ["teacher"],
      },
      {
        ...newSetupTimetable(),
        subject: "Chinese",
        days: [5],
        time: "18:00",
        teachers: ["teacher"],
      },
    ];
    draft.students = [setupStudent({ id: "student", name: "Maya" }, now)];
    const commands = buildCohortSetupCommands(draft, now);
    const saved = execute(emptyState(), commands, actor, now, 0);
    assert.deepEqual(saved, preview(emptyState(), commands, actor, now).next);
    assert.equal(saved.courses[0].endRule, endRule);
    assert.equal(saved.courses[0].target, Number(target));
    assert.equal(saved.courses[0].payExcusedStudents, true);
    assert.equal(saved.sessions.length, count);
    assert.equal(saved.sessions[0].date, "2026-09-29");
    assert.equal(saved.sessions.at(-1)!.minutes, finalMinutes);
    assert.ok(saved.obligations.some((o) => o.date === "2026-09-29"));
    draft.end = "2026-09-29";
    assert.throws(
      () => preview(emptyState(), buildCohortSetupCommands(draft, now), actor, now),
      /target cannot be met/i,
    );
  }
});

test("guided setup includes lessons earlier today and uses the cohort timezone", () => {
  const draft = fixture();
  Object.assign(draft, { start: "2026-10-03", end: "2026-10-03", students: [] });
  draft.timetables = [
    {
      ...newSetupTimetable(),
      subject: "Chinese",
      days: [6],
      time: "15:00",
      timezone: "Asia/Shanghai",
    },
    {
      ...newSetupTimetable(),
      subject: "Chinese",
      days: [6],
      time: "17:00",
      timezone: "Asia/Shanghai",
    },
    {
      ...newSetupTimetable(),
      subject: "Chinese",
      days: [6],
      time: "07:00",
      timezone: "Asia/Shanghai",
    },
  ];
  const commands = buildCohortSetupCommands(draft, now);
  assert.deepEqual(
    commands.filter((c) => c.type === "plan.set").map((c) => !!c.data.historical),
    [true, false, true],
  );
  const saved = execute(emptyState(), commands, actor, now, 0);
  assert.equal(saved.sessions.length, 3);
  assert.equal(saved.sessions.filter((s) => s.startsAt < now).length, 2);
  assert.ok(saved.sessions.every((s) => s.status === "planned"));
});

test("incomplete target-based courses can be saved as drafts and require a timetable before activation", () => {
  const draft = fixture();
  Object.assign(draft, {
    status: "draft",
    endRule: "sessions",
    target: "35",
    timetables: [],
    students: [],
  });
  const saved = execute(emptyState(), buildCohortSetupCommands(draft, now), actor, now, 0);
  assert.equal(saved.courses[0].target, 35);
  assert.equal(saved.courses[0].status, "draft");
  assert.equal(saved.sessions.length, 0);
  assert.throws(
    () =>
      execute(
        saved,
        [
          {
            id: "activate-target",
            type: "course.status",
            courseId: draft.id,
            reason: "Publish",
            data: { status: "active" },
          },
        ],
        actor,
        now,
        saved.revision,
      ),
    /target cannot be met/i,
  );
});

test("changing the beginning during guided setup updates inherited dates in every command", () => {
  const draft = fixture();
  draft.timetables[0].from = draft.start;
  draft.timetables[0].every = "2";
  draft.students[0].from = draft.start;
  const next = updateCohortSetup(draft, { start: "2026-09-29" });
  assert.equal(draft.start, "2026-10-05", "the original draft is retained");
  const commands = buildCohortSetupCommands(next, now);
  for (const c of commands.filter(
    (c) => ["tuition.set", "rate.set"].includes(c.type) && !c.data.studentId,
  ))
    assert.equal(c.data.from, next.start);
  const plan = commands.find((c) => c.type === "plan.set")!;
  assert.equal(plan.data.from, next.start);
  assert.equal(plan.data.anchor, next.start);
  assert.equal(plan.data.every, 2);
  assert.equal(commands.find((c) => c.type === "enrollment.set")!.data.from, next.start);
  assert.equal(
    commands.find((c) => c.type === "tuition.set" && c.data.studentId === "student")!.data.from,
    next.start,
  );
  assert.equal(commands.filter((c) => c.type === "plan.set")[1].data.from, "2026-10-07");
  assert.equal(
    commands.find((c) => c.type === "enrollment.set" && c.data.studentId === "late")!.data.from,
    "2026-10-12",
  );
});

test("guided setup rejects timetable timezone overrides", () => {
  const draft = fixture();
  draft.timetables[0].timezone = "Asia/Dubai";
  assert.throws(() => buildCohortSetupCommands(draft, now), /cohort timezone/i);
});

test("admin and teacher setup persist every combination of scoring choices without altering billing", () => {
  for (const role of ["admin", "teacher"])
    for (let mask = 0; mask < 16; mask++) {
      const draft = fixture();
      draft.learningFeatures = {
        classwork: !!(mask & 1),
        homework: !!(mask & 2),
        attendance: !!(mask & 4),
        exams: !!(mask & 8),
      };
      const teacherId = role === "teacher" ? "teacher" : undefined;
      const commands = buildCohortSetupCommands(draft, now, teacherId);
      const actor = { id: role, role, active: true };
      const reviewed = preview(emptyState(), commands, actor, now);
      const saved = execute(emptyState(), commands, actor, now, 0);
      assert.deepEqual(saved.courses[0].learningFeatures, draft.learningFeatures);
      assert.deepEqual(
        JSON.parse(JSON.stringify(saved)).courses[0].learningFeatures,
        draft.learningFeatures,
      );
      assert.deepEqual(saved, reviewed.next);
      assert.equal(saved.sessions.length, 5);
      assert.equal(saved.events[0].amount, 15000);
      const replayed = execute(saved, commands, actor, now, 1);
      assert.equal(replayed.courses.length, 1);
      assert.deepEqual(replayed.courses[0].learningFeatures, draft.learningFeatures);
    }
});

test("malformed cohort scoring choices cannot enter creation state", () => {
  for (const invalid of [
    null,
    [],
    {},
    { attendance: true },
    { classwork: true, homework: true, attendance: true, exams: "false" },
  ]) {
    const commands = buildCohortSetupCommands(fixture(), now);
    commands[0].data.learningFeatures = invalid;
    assert.throws(
      () => execute(emptyState(), commands, actor, now, 0),
      /valid cohort scoring options/,
    );
  }
});

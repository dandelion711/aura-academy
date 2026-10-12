import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, execute, preview, type Command } from "./domain.ts";
import { reviewAccountChanges } from "./review-impact.ts";

const now = "2026-10-01T00:00:00.000Z";
const actor = { id: "admin", role: "admin", active: true };
let sequence = 0;
const command = (type: string, data: Command["data"], courseId = "cohort-a"): Command => ({
  id: `change-${++sequence}`,
  type,
  data,
  courseId,
  reason: "Review regression",
});
function fixture() {
  const commands: Command[] = [];
  for (const id of ["cohort-a", "cohort-b"]) {
    commands.push({
      ...command(
        "course.create",
        {
          id,
          name: id,
          start: "2026-10-05",
          end: "2026-10-26",
          timezone: "UTC",
          subjects: [{ id: "subject", name: "Speaking" }],
        },
        id,
      ),
      courseId: undefined,
    });
    commands.push(
      command(
        "plan.set",
        {
          series: `weekly-${id}`,
          subjectId: "subject",
          from: "2026-10-05",
          days: [1],
          time: "12:00",
          minutes: 60,
          teachers: [],
        },
        id,
      ),
    );
    for (const studentId of ["student-a", "student-b"])
      commands.push(command("enrollment.set", { studentId, from: "2026-10-05" }, id));
    commands.push(
      command("tuition.set", { from: "2026-10-05", amount: 1000, currency: "USD" }, id),
    );
    commands.push(command("course.status", { status: "active" }, id));
  }
  return execute(emptyState(), commands, actor, now, 0);
}

test("cohort details hide every unchanged student payment", () => {
  const review = preview(
    fixture(),
    [command("course.edit", { name: "Renamed cohort" })],
    actor,
    now,
  );
  assert.ok(review.after.length >= 4);
  assert.deepEqual(reviewAccountChanges(review.before, review.after), []);
});

test("a student price change hides other students and unaffected cohorts", () => {
  const review = preview(
    fixture(),
    [
      command("tuition.set", {
        studentId: "student-a",
        from: "2026-10-05",
        amount: 2000,
        currency: "USD",
      }),
    ],
    actor,
    now,
  );
  const changes = reviewAccountChanges(review.before, review.after);
  assert.deepEqual(
    changes.map(({ account }) => [account.courseId, account.studentId]),
    [["cohort-a", "student-a"]],
  );
  assert.ok(changes[0].fields.some((field) => field.key === "charges"));
  assert.ok(!changes[0].fields.some((field) => field.key === "received"));
});

test("a receipt includes shared-wallet effects across cohorts and hides other students", () => {
  const review = preview(
    fixture(),
    [
      command("receipt.record", {
        studentId: "student-a",
        amount: 5000,
        currency: "USD",
        date: "2026-10-01",
        reference: "bank",
      }),
    ],
    actor,
    now,
  );
  const changes = reviewAccountChanges(review.before, review.after);
  assert.deepEqual(
    new Set(changes.map(({ account }) => account.courseId)),
    new Set(["cohort-a", "cohort-b"]),
  );
  assert.ok(changes.every(({ account }) => account.studentId === "student-a"));
  assert.ok(changes.some(({ fields }) => fields.some((field) => field.key === "received")));
});

test("recreated charge IDs and credit attribution alone do not show unrelated balances", () => {
  const review = preview(
    fixture(),
    [command("course.edit", { name: "Renamed cohort" })],
    actor,
    now,
  );
  const after = review.after.map((account) => ({
    ...account,
    credit: 999,
    coverage: account.coverage.map((charge) => ({ ...charge, id: `regenerated-${charge.id}` })),
  }));
  assert.deepEqual(reviewAccountChanges(review.before, after), []);
});

test("removed and new currency accounts remain visible with their before and after amounts", () => {
  const review = preview(
    fixture(),
    [command("course.edit", { name: "Renamed cohort" })],
    actor,
    now,
  );
  const before = review.before.slice(0, 1);
  const after = [{ ...before[0], currency: "EUR" }];
  const changes = reviewAccountChanges(before, after);
  assert.equal(changes.length, 2);
  assert.equal(changes[0].after, undefined);
  assert.equal(changes[1].before, undefined);
  assert.deepEqual(
    changes.map(({ account }) => account.currency),
    ["USD", "EUR"],
  );
});

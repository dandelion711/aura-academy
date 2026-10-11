import test from "node:test";
import assert from "node:assert/strict";
import { operations, validateChangeFields, type Operation } from "./forms.ts";

const operation = (type: string) => operations.find((op) => op.type === type)!;

test("cohort changes reject blank required fields before staging", () => {
  const op = operation("course.create");
  const values = {
    name: "English",
    languageCode: "ENG",
    start: "2026-10-01",
    timezone: "Asia/Shanghai",
    subjectNames: "English",
  };
  assert.doesNotThrow(() => validateChangeFields(op, values, "New cohort"));
  for (const field of op.fields.filter((f) => !f.optional)) {
    for (const empty of [undefined, null, "", " \n "]) {
      assert.throws(
        () => validateChangeFields(op, { ...values, [field.key]: empty }, "New cohort"),
        /Complete/,
      );
    }
  }
  assert.throws(() => validateChangeFields(op, values, " \n "), /reason/);
});

test("required selections and weekdays cannot be empty", () => {
  for (const type of ["sessions", "students", "courses", "obligations", "weekdays"] as const) {
    const op: Operation = {
      type: "test",
      label: "Test",
      group: "Test",
      help: "",
      fields: [{ key: "selection", label: "Selection", type }],
    };
    for (const empty of [[], [""]])
      assert.throws(
        () => validateChangeFields(op, { selection: empty }, "Change"),
        /Complete selection/,
      );
    assert.doesNotThrow(() => validateChangeFields(op, { selection: [0] }, "Change"));
  }
});

test("allocation rows must be complete, including optional allocations when added", () => {
  for (const optional of [false, true]) {
    const op: Operation = {
      type: "test",
      label: "Test",
      group: "Test",
      help: "",
      fields: [{ key: "allocations", label: "Allocations", type: "allocations", optional }],
    };
    const leg = { studentId: "student", courseId: "course", amount: 0 };
    assert.doesNotThrow(() => validateChangeFields(op, { allocations: [leg] }, "Change"));
    for (const key of Object.keys(leg))
      assert.throws(
        () => validateChangeFields(op, { allocations: [{ ...leg, [key]: " " }] }, "Change"),
        /Complete allocation/,
      );
    if (optional)
      assert.doesNotThrow(() => validateChangeFields(op, { allocations: [] }, "Change"));
    else assert.throws(() => validateChangeFields(op, { allocations: [] }, "Change"), /Complete/);
  }
});

test("optional fields, zero numbers and unchecked switches remain valid", () => {
  const op: Operation = {
    type: "test",
    label: "Test",
    group: "Test",
    help: "",
    fields: [
      { key: "amount", label: "Amount", type: "number" },
      { key: "enabled", label: "Enabled", type: "check" },
      { key: "teachers", label: "Teachers", type: "teachers", optional: true },
      { key: "end", label: "End", type: "date", optional: true },
    ],
  };
  assert.doesNotThrow(() =>
    validateChangeFields(op, { amount: 0, enabled: false, teachers: [], end: "" }, "Change"),
  );
});

test("student discount editors accept prices and expose no percentage or reduction fields", () => {
  const op = operation("tuition.set");
  assert.ok(op.fields.some((f) => f.key === "discountedAmount"));
  assert.ok(
    operations.every((o) =>
      o.fields.every((f) => !["percentOff", "fixedOff", "discountPercent"].includes(f.key)),
    ),
  );
});

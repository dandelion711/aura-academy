import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Tuition } from "./domain.ts";
import { filterCourseState } from "./access.ts";
import { studentTuitionPrices } from "./student-pricing.ts";

const now = "2026-10-11T12:00:00Z";
function fixture() {
  const state = emptyState();
  state.courses = [
    {
      id: "class",
      name: "English",
      start: "2026-10-01",
      end: null,
      timezone: "Asia/Dubai",
      status: "active",
      endRule: "date",
      target: 0,
      dueDays: 0,
      subjects: [
        { id: "speaking", name: "Speaking" },
        { id: "writing", name: "Writing" },
      ],
    },
  ];
  state.enrollments = [
    {
      id: "enrollment",
      courseId: "class",
      studentId: "student",
      from: "2026-10-01",
      until: null,
      pauses: [],
    },
  ];
  const full: Tuition = {
    id: "full",
    courseId: "class",
    studentId: null,
    subjectId: null,
    from: "2026-10-01",
    until: null,
    amount: 30000,
    currency: "EUR",
    basis: "month",
    units: 1,
    percentOff: 0,
    fixedOff: 0,
  };
  state.terms = [full, { ...full, id: "personal", studentId: "student", discountedAmount: 24500 }];
  return state;
}
const prices = (state = fixture()) => studentTuitionPrices(state, "class", "student", now);

test("student billing displays 300 → 245, 55 saved and a rounded 18% discount", () => {
  const [price] = prices();
  assert.equal(price.fullPrice, 30000);
  assert.equal(price.studentPrice, 24500);
  assert.equal(price.savings, 5500);
  assert.equal(price.discountPercent, 18);
  assert.equal(price.basis, "month");
  assert.deepEqual(price.subjects, []);
});

test("student response includes only own and standard prices; teachers receive none", () => {
  const state = fixture();
  state.terms.push({ ...state.terms[1], id: "private", studentId: "someone-else" });
  state.terms.push({ ...state.terms[0], id: "hidden", courseId: "hidden-class" });
  const safe = filterCourseState(state, "student", "student");
  assert.deepEqual(
    safe.terms.map((term) => term.id),
    ["full", "personal"],
  );
  assert.equal(prices(safe)[0].studentPrice, 24500);
  assert.deepEqual(filterCourseState(state, "teacher", "teacher").terms, []);
  assert.deepEqual(filterCourseState(state, "stranger", "student").terms, []);
});

test("full price, free tuition and historical direct-price agreements are supported", () => {
  const state = fixture();
  state.terms[1].discountedAmount = 0;
  assert.equal(prices(state)[0].discountPercent, 100);
  delete state.terms[1].discountedAmount;
  state.terms[1].amount = 24500;
  assert.equal(prices(state)[0].fullPrice, 30000);
  state.terms.pop();
  assert.equal(prices(state)[0].savings, 0);
});

test("expired, future and retired agreements do not replace the current price", () => {
  const state = fixture();
  const personal = state.terms.pop()!;
  state.terms.push(
    { ...personal, until: "2026-10-11" },
    { ...personal, id: "future", from: "2026-11-01" },
    { ...personal, id: "retired", retired: true },
  );
  assert.equal(prices(state)[0].studentPrice, 30000);
});

test("subject rates and incompatible purchase units are never conflated", () => {
  const state = fixture();
  state.terms[1].subjectId = "speaking";
  assert.deepEqual(
    prices(state).map((price) => price.subjects),
    [["Speaking"], ["Writing"]],
  );
  delete state.terms[1].discountedAmount;
  state.terms[1].amount = 24500;
  state.terms[1].basis = "package";
  state.terms[1].units = 8;
  assert.equal(prices(state)[0].savings, 0);
});

test("course start pricing is visible before the first lesson and prices use class timezone", () => {
  const state = fixture();
  assert.equal(
    studentTuitionPrices(state, "class", "student", "2026-09-01T00:00:00Z")[0].studentPrice,
    24500,
  );
  state.terms[1].until = "2026-10-12";
  assert.equal(
    studentTuitionPrices(state, "class", "student", "2026-10-11T21:00:00Z")[0].studentPrice,
    30000,
  );
});

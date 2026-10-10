import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluationCsv } from "./evaluation-export.ts";
const evaluation = {
  id: "internal",
  evaluation_id: "01-AB12C",
  submission_number: 1,
  submitted_on: "2025-10-17",
  class_id: "course",
  component: "midterm" as const,
  attitude: 0,
  content: 20,
  methodology: 40,
  results: 20,
  liked: 'Practical, "fun"\nlessons',
  improvements: '=HYPERLINK("https://example.invalid")',
};
test("export includes anonymous ID, date and all questions without identity or internal IDs", () => {
  const legacyResponse = { ...evaluation, student_id: "secret-identity" };
  const csv = evaluationCsv([legacyResponse], [{ id: "course", name: "Chinese" }], (text) => text);
  assert.ok(csv.startsWith('\uFEFF"Evaluation ID","Submission date","Course","Exam"'));
  assert.ok(csv.includes('"01-AB12C","2025-10-17","Chinese","Midterm exam","0","20","40","20"'));
  assert.ok(csv.includes('"Teaching methodology (0–40)"'));
  assert.ok(csv.includes('"Practical, ""fun""\nlessons"'));
  assert.ok(csv.includes("\"'=HYPERLINK("));
  assert.ok(!csv.includes("secret-identity") && !csv.includes("internal"));
});
test("export localizes headers and neutralizes formulas in course names and optional text", () => {
  const csv = evaluationCsv(
    [{ ...evaluation, liked: "\t+SUM(1,2)", improvements: "@SUM(1,2)" }],
    [{ id: "course", name: "-course" }],
    (text) => `translated ${text}`,
  );
  assert.ok(csv.includes('"translated Submission date"'));
  assert.ok(csv.includes('"translated Teaching attitude (0–20)"'));
  assert.ok(csv.includes('"\'-course"'));
  assert.ok(csv.includes('"\'\t+SUM(1,2)"'));
  assert.ok(csv.includes('"\'@SUM(1,2)"'));
});

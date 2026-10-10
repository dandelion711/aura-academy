import assert from "node:assert/strict";
import { test } from "node:test";
import {
  emptyAssessment,
  evaluationLocked,
  examAvailable,
  validEvaluation,
  evaluationQuestions,
  type TeacherEvaluationSubmission,
} from "./domain.ts";
const evaluation: TeacherEvaluationSubmission = {
  class_id: "course",
  component: "midterm",
  attitude: 0,
  content: 20,
  methodology: 40,
  results: 20,
  liked: "",
  improvements: "",
};
test("evaluation accepts inclusive boundaries and optional empty answers", () => {
  assert.equal(validEvaluation(evaluation), true);
  for (const { key, max } of evaluationQuestions) {
    for (const value of [-1, max + 1, 0.5, NaN, Infinity])
      assert.equal(validEvaluation({ ...evaluation, [key]: value }), false, `${key}: ${value}`);
  }
  assert.equal(validEvaluation({ ...evaluation, liked: "x".repeat(4001) }), false);
});
test("no uploaded exam is an empty state; zero scores trigger evaluation", () => {
  const a = emptyAssessment("course", "student");
  assert.equal(a.midterm_evaluation_required, true);
  assert.equal(a.final_evaluation_required, false);
  assert.equal(examAvailable(a, "midterm"), false);
  assert.equal(evaluationLocked(a, "midterm"), false);
  assert.equal(evaluationLocked({ ...a, midterm_score: 0 }, "midterm"), true);
  assert.equal(
    evaluationLocked({ ...a, midterm_url: "https://example.invalid/exam" }, "midterm"),
    true,
  );
  assert.equal(evaluationLocked({ ...a, midterm_available: true }, "midterm"), true);
  assert.equal(
    evaluationLocked(
      { ...a, midterm_available: true, midterm_evaluation_completed: true },
      "midterm",
    ),
    false,
  );
  assert.equal(evaluationLocked({ ...a, final_score: 0 }, "final"), false);
  assert.equal(
    evaluationLocked({ ...a, final_score: 0, final_evaluation_required: true }, "final"),
    true,
  );
});

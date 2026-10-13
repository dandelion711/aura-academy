import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyAssessment, defaultWeights, finalScore, validWeights, safeUrl } from "./domain.ts";
const a = {
  ...emptyAssessment("course", "student"),
  midterm_score: 80,
  final_score: 90,
  performance_score: 100,
};
test("default weights produce the final course score", () => assert.equal(finalScore(a), 92));
test("changing final weight changes the result", () =>
  assert.equal(
    finalScore(a, { midterm_weight: 10, final_weight: 80, performance_weight: 10 }),
    90,
  ));
test("missing grades are not silently converted to zero", () => {
  assert.equal(finalScore({ ...a, final_score: null }), null);
  assert.equal(finalScore(undefined), null);
  assert.equal(finalScore({ ...a, final_score: 0 }), 56);
  assert.equal(finalScore({ ...a, midterm_score: NaN }), null);
});
test("weights must be finite, nonnegative and total 100", () => {
  assert.equal(validWeights(defaultWeights), true);
  assert.equal(validWeights({ ...defaultWeights, final_weight: 50 }), false);
  assert.equal(
    validWeights({ midterm_weight: -10, final_weight: 70, performance_weight: 40 }),
    false,
  );
  assert.equal(validWeights({ ...defaultWeights, final_weight: NaN }), false);
  assert.equal(finalScore(a, { ...defaultWeights, final_weight: 50 }), null);
});
test("weighted score rounds to the nearest whole number", () =>
  assert.equal(
    finalScore({ ...a, midterm_score: 81.23, final_score: 89.78, performance_score: 97.11 }),
    91,
  ));
test("final scores round to the nearest whole number with half ties in the student's favor", () => {
  for (const [score, expected] of [
    [66.5, 67],
    [66.01, 66],
    [66.49, 66],
    [66.51, 67],
    [66, 66],
    [0, 0],
    [99.99, 100],
    [100, 100],
  ]) {
    assert.equal(
      finalScore({ ...a, midterm_score: score, final_score: score, performance_score: score }),
      expected,
    );
  }
  assert.equal(
    finalScore({ ...a, midterm_score: 66, final_score: 66, performance_score: 66.01 }),
    66,
  );
});
test("record links reject executable schemes and embedded credentials", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,test",
    "http://example.com",
    "https://user:pass@example.com",
    "//example.com",
    "invalid",
  ])
    assert.equal(safeUrl(url), undefined);
  assert.equal(safeUrl("https://example.com/paper"), "https://example.com/paper");
});

test("Certificates from multiple cohorts are newest first without mutating API data", async () => {
  const { newestCertificates } = await import("./domain.ts");
  const certificates = [
    { credential_code: "OLD", class_id: "old", issued_at: "2025-09-01T00:00:00Z" },
    { credential_code: "NEW", class_id: "current", issued_at: "2026-10-01T00:00:00Z" },
    { credential_code: "MID", class_id: "third", issued_at: "2026-06-01T00:00:00Z" },
  ] as import("./domain.ts").Certificate[];
  assert.deepEqual(
    newestCertificates(certificates).map((c) => c.credential_code),
    ["NEW", "MID", "OLD"],
  );
  assert.equal(certificates[0].credential_code, "OLD");
});

test("cohort choices control certificate readiness and renormalize only enabled grades", async () => {
  const { enabledComponents, effectiveWeights, assessmentsReady } = await import("./domain.ts");
  for (let mask = 0; mask < 16; mask++) {
    const features = {
      classwork: !!(mask & 1),
      homework: !!(mask & 2),
      attendance: !!(mask & 4),
      exams: !!(mask & 8),
    };
    const performance = features.classwork || features.homework || features.attendance;
    const enabled = enabledComponents(features);
    const assessment = {
      ...a,
      ...(!features.exams ? { midterm_score: null, final_score: null } : {}),
      ...(!performance ? { performance_score: null } : {}),
    };
    assert.equal(assessmentsReady(assessment, features), true);
    assert.equal(assessmentsReady(undefined, features), !enabled.length);
    assert.equal(
      finalScore(assessment, defaultWeights, features),
      !enabled.length ? null : !features.exams ? 100 : performance ? 92 : 87,
    );
    const weights = effectiveWeights(defaultWeights, features);
    assert.equal(
      weights.midterm_weight + weights.final_weight + weights.performance_weight,
      enabled.length ? 100 : 0,
    );
    for (const key of enabled) {
      assert.equal(assessmentsReady({ ...assessment, [`${key}_score`]: null }, features), false);
      assert.equal(
        finalScore({ ...assessment, [`${key}_score`]: 0 }, defaultWeights, features) !== null,
        true,
      );
    }
  }
  const performanceOnly = { classwork: true, homework: false, attendance: false, exams: false };
  assert.equal(
    finalScore(a, { midterm_weight: 100, final_weight: 0, performance_weight: 0 }, performanceOnly),
    100,
  );
  assert.equal(finalScore({ ...a, performance_score: 0 }, defaultWeights, performanceOnly), 0);
});

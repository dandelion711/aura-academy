import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyAssessment, type Certificate, type Workspace } from "./domain.ts";
import { certificateRecords, matchesRecord } from "./workspace.ts";

const certificate: Certificate = {
  id: "issued",
  class_id: "course",
  student_id: "one",
  title: "Diploma",
  credential_code: "AB-ENG-12345",
  issued_at: "2026-09-10",
  language_code: "ENG",
  document_language: "English",
  verification_token: "token",
  details: { student_name: "Original name" },
  issuer: null,
  revoked_at: null,
  revocation_reason: null,
};
function fixture(): Workspace {
  return {
    people: [{ id: "one", full_name: "Current name" }],
    courses: [
      {
        id: "course",
        status: "active",
        name: "English B2",
        language: "English",
        level: "B2",
        starts_on: null,
        ends_on: null,
      },
    ],
    enrollments: ["one", "two", "three"].map((student_id) => ({ student_id, class_id: "course" })),
    assessments: [
      {
        ...emptyAssessment("course", "two"),
        midterm_score: 0,
        final_score: 90,
        performance_score: 80,
        midterm_evaluation_required: true,
      },
    ],
    certificates: [
      certificate,
      { ...certificate, id: "revoked", student_id: "two", revoked_at: "2026-10-01" },
    ],
    requests: [],
    grading: [],
    templates: [],
    evidence: [],
  };
}

test("issuance queue matches both course and student, excludes active awards and accepts zero scores", () => {
  const data = fixture();
  const { progress, certificates } = certificateRecords(data);
  assert.deepEqual(
    progress.map((row) => row.ready),
    [false, true, false],
  );
  assert.equal(progress[0].certificate?.id, "issued");
  assert.equal(progress[1].certificate, undefined);
  assert.equal(certificates[0].recipient, "Original name");
  assert.equal(certificates[0].courseName, "English B2");
  const student = certificateRecords(data, "two");
  assert.equal(student.progress.length, 1);
  assert.equal(student.progress[0].score, null);
});
test("ungraded courses can issue without scores, drafts cannot", () => {
  const data = fixture();
  data.courses[0].learning_features = {
    classwork: false,
    homework: false,
    attendance: false,
    exams: false,
  };
  assert.deepEqual(
    certificateRecords(data).progress.map((row) => row.ready),
    [false, true, true],
  );
  data.courses[0].status = "draft";
  assert.equal(
    certificateRecords(data).progress.some((row) => row.ready),
    false,
  );
});
test("search matches words across fields in any order", () => {
  assert.ok(matchesRecord("  B2   aLex  ", "Alex Morgan", "English B2"));
  assert.ok(!matchesRecord("B2 Alex", "Alex Morgan", "English A2"));
});

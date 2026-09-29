import { defaultWeights, type Workspace } from "./domain";
export function previewWorkspace(studentId: string): Workspace {
  const courseId = "preview-course";
  return {
    courses: [
      {
        id: courseId,
        name: "English B2 · Academic communication",
        language: "English",
        level: "B2",
        status: "active",
        starts_on: "2026-06-01",
        ends_on: "2026-08-31",
      },
    ],
    people: [{ id: studentId, full_name: "Alex Morgan" }],
    enrollments: [{ class_id: courseId, student_id: studentId }],
    grading: [{ class_id: courseId, ...defaultWeights }],
    assessments: [
      {
        class_id: courseId,
        student_id: studentId,
        midterm_score: 86,
        final_score: 92,
        performance_score: 94,
        midterm_url: "",
        final_url: "",
        performance_url: "",
        feedback: "Strong progress in academic speaking and written expression.",
      },
    ],
    certificates: [],
    templates: [
      {
        id: "preview-template",
        name: "Course completion",
        title: "Certificate of Completion",
        statement:
          "This certifies that the student named below has successfully completed the course of study described in this certificate.",
        required_fields: [],
      },
    ],
    requests: [],
    evidence: [],
  };
}

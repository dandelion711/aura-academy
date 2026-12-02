import { evaluationQuestions, labels, type Course, type TeacherEvaluation } from "./domain.ts";
import { csvCell } from "../csv.ts";

export function evaluationCsv(
  evaluations: TeacherEvaluation[],
  courses: Pick<Course, "id" | "name">[],
  tr: (message: string) => string,
) {
  const headers = [
    "Evaluation ID",
    "Submission date",
    "Course",
    "Exam",
    ...evaluationQuestions.map(({ title, max }) => `${tr(title)} (0–${max})`),
    tr("What aspects of the course or instruction were most effective? (optional)"),
    tr("What suggestions do you have for improving the course or instruction? (optional)"),
  ];
  const rows = evaluations.map((evaluation) => [
    evaluation.evaluation_id,
    evaluation.submitted_on,
    courses.find((course) => course.id === evaluation.class_id)?.name ?? evaluation.class_id,
    tr(labels[evaluation.component]),
    ...evaluationQuestions.map(({ key }) => evaluation[key]),
    evaluation.liked,
    evaluation.improvements,
  ]);
  return (
    "\uFEFF" +
    [headers.map((header, i) => (i < 4 ? tr(header) : header)), ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n")
  );
}

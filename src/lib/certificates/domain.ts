import type { CohortStatus } from "../cohort-status.ts";
import {
  learningFeatures,
  hasPerformanceScores,
  type LearningFeatures,
} from "../course-platform/learning-features.ts";

export const components = ["midterm", "final", "performance"] as const;
export type Component = (typeof components)[number];
export const labels: Record<Component, string> = {
  midterm: "Midterm exam",
  final: "Final exam",
  performance: "Performance",
};
export type Weights = { midterm_weight: number; final_weight: number; performance_weight: number };
export const defaultWeights: Weights = {
  midterm_weight: 20,
  final_weight: 40,
  performance_weight: 40,
};
export type Assessment = {
  class_id: string;
  student_id: string;
  midterm_score: number | null;
  final_score: number | null;
  performance_score: number | null;
  midterm_url: string;
  final_url: string;
  performance_url: string;
  feedback: string;
  midterm_evaluation_required?: boolean;
  final_evaluation_required?: boolean;
  midterm_evaluation_waiver_confirmed?: boolean;
  midterm_available?: boolean;
  final_available?: boolean;
  midterm_evaluation_completed?: boolean;
  final_evaluation_completed?: boolean;
};
export function validWeights(w: Weights) {
  const values = components.map((k) => Number(w[`${k}_weight`]));
  return (
    values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100) &&
    Math.abs(values.reduce((a, b) => a + b, 0) - 100) < 0.000001
  );
}
export function enabledComponents(features?: LearningFeatures | null): Component[] {
  const enabled = learningFeatures(features);
  return components.filter((k) =>
    k === "performance" ? hasPerformanceScores(enabled) : enabled.exams,
  );
}
/** Preserve relative weights, distributing evenly if every remaining weight was zero. */
export function effectiveWeights(w: Weights, features?: LearningFeatures | null): Weights {
  const enabled = enabledComponents(features);
  const total = enabled.reduce((sum, key) => sum + Number(w[`${key}_weight`]), 0);
  const result = Object.fromEntries(
    components.map((key) => [
      `${key}_weight`,
      enabled.includes(key)
        ? total
          ? (w[`${key}_weight`] * 100) / total
          : 100 / enabled.length
        : 0,
    ]),
  ) as Weights;
  if (enabled.length && enabled.length !== components.length) {
    for (const key of enabled)
      result[`${key}_weight`] = Math.round(result[`${key}_weight`] * 100) / 100;
    const last = enabled[enabled.length - 1];
    result[`${last}_weight`] =
      100 - enabled.slice(0, -1).reduce((sum, key) => sum + result[`${key}_weight`], 0);
  }
  return result;
}
export function assessmentsReady(a: Assessment | undefined, features?: LearningFeatures | null) {
  const enabled = enabledComponents(features);
  return (
    !enabled.length ||
    (!!a &&
      enabled.every(
        (key) => a[`${key}_score`] != null && Number.isFinite(Number(a[`${key}_score`])),
      ))
  );
}
export function finalScore(
  a: Assessment | undefined,
  w: Weights = defaultWeights,
  features?: LearningFeatures | null,
): number | null {
  const enabled = enabledComponents(features);
  if (!a || !enabled.length || !validWeights(w) || !assessmentsReady(a, features)) return null;
  const weights = effectiveWeights(w, features);
  return Math.round(
    enabled.reduce((sum, k) => sum + Number(a[`${k}_score`]) * Number(weights[`${k}_weight`]), 0) /
      100,
  );
}
export function safeUrl(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}
export type Template = {
  id: string;
  name: string;
  title: string;
  statement: string;
  required_fields: string[];
};
export type Certificate = {
  id?: string;
  student_id?: string;
  class_id?: string;
  template_id?: string;
  title: string;
  credential_code: string;
  verification_token: string;
  language_code: string;
  document_language: string;
  issued_at: string;
  details: Record<string, string | number | null> | null;
  issuer: { name: string; email: string; phone: string; position: string } | null;
  revoked_at: string | null;
  revocation_reason: string | null;
  file_url?: string;
};
export type PaperRequest = {
  id: string;
  certificate_id: string;
  requester_name: string;
  organization: string;
  email: string;
  purpose: string;
  papers: string[];
  status: string;
  staff_note: string;
  created_at: string;
};
export type Course = {
  learning_features?: LearningFeatures;
  id: string;
  name: string;
  language: string;
  language_code?: string | null;
  level: string;
  status: CohortStatus;
  starts_on: string | null;
  ends_on: string | null;
};
export type Person = { id: string; full_name: string };
export type Enrollment = { class_id: string; student_id: string };
export type Workspace = {
  courses: Course[];
  people: Person[];
  enrollments: Enrollment[];
  assessments: Assessment[];
  grading: (Weights & { class_id: string })[];
  certificates: Certificate[];
  templates: Template[];
  requests: PaperRequest[];
  evaluations?: TeacherEvaluation[];
  evidence: { id: string; midterm_url: string; final_url: string; performance_url: string }[];
};
export function emptyAssessment(class_id: string, student_id: string): Assessment {
  return {
    class_id,
    student_id,
    midterm_score: null,
    final_score: null,
    performance_score: null,
    midterm_url: "",
    final_url: "",
    performance_url: "",
    feedback: "",
    midterm_evaluation_required: true,
    final_evaluation_required: false,
    midterm_evaluation_waiver_confirmed: false,
  };
}

/** Sort a copy so API and preview records share the same stable presentation order. */
export function newestCertificates(certificates: Certificate[]): Certificate[] {
  return [...certificates].sort(
    (a, b) =>
      Date.parse(b.issued_at) - Date.parse(a.issued_at) ||
      a.credential_code.localeCompare(b.credential_code),
  );
}

export type ExamComponent = "midterm" | "final";
export type EvaluationAnswers = {
  attitude: number;
  content: number;
  methodology: number;
  results: number;
  liked: string;
  improvements: string;
};
export type TeacherEvaluationSubmission = EvaluationAnswers & {
  class_id: string;
  component: ExamComponent;
};
export type TeacherEvaluation = TeacherEvaluationSubmission & {
  id: string;
  evaluation_id: string;
  submission_number: number;
  submitted_on: string;
};
export const evaluationQuestions = [
  {
    key: "attitude",
    max: 20,
    title: "Teaching attitude",
    description:
      "The instructor is well-prepared, punctual, and conscientious in class, treats students with respect, and provides timely, constructive feedback on assignments and questions.",
  },
  {
    key: "content",
    max: 20,
    title: "Course content",
    description:
      "Course content is well-structured and aligned with the syllabus, pitched at an appropriate level of difficulty, and integrates core language skills with practical usage and relevant cultural context.",
  },
  {
    key: "methodology",
    max: 40,
    title: "Teaching methodology",
    description:
      "Explanations are clear, logical, and well-paced, with key concepts and common difficulties addressed effectively. The instructor encourages active classroom interaction and adapts teaching methods to students' comprehension.",
  },
  {
    key: "results",
    max: 20,
    title: "Teaching effectiveness",
    description:
      "Classes are focused and productive. Through this stage of the course, I have achieved the expected learning goals and strengthened my practical proficiency and confidence in the target language.",
  },
] as const;
export function validEvaluation(evaluation: EvaluationAnswers) {
  return (
    evaluationQuestions.every(
      ({ key, max }) =>
        Number.isInteger(evaluation[key]) && evaluation[key] >= 0 && evaluation[key] <= max,
    ) &&
    evaluation.liked.length <= 4000 &&
    evaluation.improvements.length <= 4000
  );
}
export function examAvailable(a: Assessment | undefined, component: ExamComponent) {
  return (
    a?.[`${component}_available`] ??
    Boolean(a && (a[`${component}_score`] !== null || a[`${component}_url`]))
  );
}
export function evaluationLocked(a: Assessment | undefined, component: ExamComponent) {
  return (
    examAvailable(a, component) &&
    Boolean(a?.[`${component}_evaluation_required`]) &&
    !a?.[`${component}_evaluation_completed`]
  );
}

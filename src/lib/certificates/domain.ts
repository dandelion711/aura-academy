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
};
export function validWeights(w: Weights) {
  const values = components.map((k) => Number(w[`${k}_weight`]));
  return (
    values.every((v) => Number.isFinite(v) && v >= 0 && v <= 100) &&
    Math.abs(values.reduce((a, b) => a + b, 0) - 100) < 0.000001
  );
}
export function finalScore(a: Assessment | undefined, w: Weights = defaultWeights): number | null {
  if (
    !a ||
    !validWeights(w) ||
    components.some((k) => a[`${k}_score`] === null || !Number.isFinite(Number(a[`${k}_score`])))
  )
    return null;
  return Math.round(
    components.reduce((sum, k) => sum + Number(a[`${k}_score`]) * Number(w[`${k}_weight`]), 0) /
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
  details: Record<string, string | number> | null;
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
  id: string;
  name: string;
  language: string;
  language_code?: string | null;
  level: string;
  status: "draft" | "active" | "archived";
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

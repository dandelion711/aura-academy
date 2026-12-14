import {
  assessmentsReady,
  defaultWeights,
  effectiveWeights,
  enabledComponents,
  evaluationLocked,
  finalScore,
  newestCertificates,
  type Certificate,
  type Enrollment,
  type Workspace,
} from "./domain.ts";
import { certificateLanguageName } from "./presentation.ts";

const enrollmentKey = (row: Enrollment) => [row.class_id, row.student_id].join(":");

// Join the register once per load. A class alone never identifies a recipient.
export function certificateRecords(data: Workspace, studentId?: string) {
  const courses = new Map(data.courses.map((c) => [c.id, c]));
  const people = new Map(data.people.map((p) => [p.id, p.full_name]));
  const grades = new Map(data.assessments.map((a) => [enrollmentKey(a), a]));
  const grading = new Map(data.grading.map((g) => [g.class_id, g]));
  const active = new Map<string, Certificate>();
  const certificates = newestCertificates(data.certificates).map((c) => {
    if (c.student_id && c.class_id && !c.revoked_at) {
      const key = enrollmentKey({ class_id: c.class_id, student_id: c.student_id });
      if (!active.has(key)) active.set(key, c);
    }
    return {
      certificate: c,
      recipient: c.details?.student_name ?? people.get(c.student_id ?? ""),
      courseName: c.details?.course_name ?? courses.get(c.class_id ?? "")?.name,
      language: certificateLanguageName(c.language_code),
    };
  });
  const byId = new Map(certificates.map((row) => [row.certificate.id, row]));
  const requests = [...data.requests]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((request) => ({ request, record: byId.get(request.certificate_id) }));

  const progress = data.enrollments
    .filter((e) => !studentId || e.student_id === studentId)
    .map((enrollment) => {
      const key = enrollmentKey(enrollment);
      const course = courses.get(enrollment.class_id);
      const features = course?.learning_features;
      const assessment = grades.get(key);
      const weights = effectiveWeights(
        grading.get(enrollment.class_id) ?? defaultWeights,
        features,
      );
      const enabled = enabledComponents(features);
      const certificate = active.get(key);
      const gradeable = Boolean(course && course.status !== "draft");
      const locked = Boolean(
        studentId &&
        (evaluationLocked(assessment, "midterm") || evaluationLocked(assessment, "final")),
      );
      return {
        key,
        enrollment,
        course,
        assessment,
        weights,
        enabled,
        certificate,
        gradeable,
        person: people.get(enrollment.student_id),
        score: locked ? null : finalScore(assessment, weights, features),
        graded: enabled.filter((k) => assessment?.[`${k}_score`] != null).length,
        ready: gradeable && !certificate && assessmentsReady(assessment, features),
      };
    });
  return { certificates, progress, requests };
}

export type CertificateRecords = ReturnType<typeof certificateRecords>;

export function matchesRecord(query: string, ...fields: unknown[]) {
  const text = fields.join(" ").toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

import { supabase, canUseSupabase } from "../supabase";
import type {
  Assessment,
  Certificate,
  Template,
  Weights,
  Workspace,
  TeacherEvaluationSubmission,
} from "./domain";
export type LanguageSuggestion = { code: string; name: string };
export async function searchCertificateLanguages(query: string): Promise<LanguageSuggestion[]> {
  const { data, error } = await client().rpc("search_certificate_languages", {
    p_query: query.trim(),
  });
  if (error) throw new Error(error.message);
  return data ?? [];
}
function client() {
  if (!supabase || !canUseSupabase())
    throw new Error("Live records are unavailable in preview mode.");
  return supabase;
}
async function rows(table: string, columns = "*") {
  const all: Record<string, unknown>[] = [];
  for (let start = 0; ; start += 500) {
    let query = client()
      .from(table)
      .select(columns)
      .order(
        [
          "course_grading",
          "course_assessments",
          "class_enrollments",
          "teacher_evaluations",
        ].includes(table)
          ? "class_id"
          : "id",
      );
    if (["course_assessments", "class_enrollments"].includes(table))
      query = query.order("student_id");
    if (table === "teacher_evaluations") query = query.order("submission_number");
    const { data, error } = await query.range(start, start + 499);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < 500) return all;
  }
}
export async function loadWorkspace(staff: boolean, admin = false): Promise<Workspace> {
  const [
    directory,
    assessments,
    grading,
    certificates,
    templates,
    requests,
    evidence,
    evaluations,
  ] = await Promise.all([
    client().rpc("certificate_directory"),
    loadAssessments(staff),
    rows("course_grading"),
    rows("certificates"),
    rows("certificate_templates"),
    staff ? rows("examination_requests") : [],
    staff ? rows("certificate_evidence") : [],
    admin ? rows("teacher_evaluations") : [],
  ]);
  if (directory.error) throw new Error(directory.error.message);
  return {
    ...directory.data,
    assessments,
    grading,
    certificates,
    templates,
    requests,
    evidence,
    evaluations,
  } as Workspace;
}
export async function saveAssessment(a: Assessment) {
  const { error } = await client()
    .from("course_assessments")
    .upsert({
      class_id: a.class_id,
      student_id: a.student_id,
      midterm_score: a.midterm_score,
      final_score: a.final_score,
      performance_score: a.performance_score,
      midterm_url: a.midterm_url,
      final_url: a.final_url,
      performance_url: a.performance_url,
      feedback: a.feedback,
      midterm_evaluation_required: a.midterm_evaluation_required ?? false,
      final_evaluation_required: a.final_evaluation_required ?? false,
      midterm_evaluation_waiver_confirmed: a.midterm_evaluation_waiver_confirmed ?? false,
      updated_at: new Date().toISOString(),
    });
  if (error) throw new Error(error.message);
}
export async function saveWeights(class_id: string, weights: Weights) {
  const { error } = await client()
    .from("course_grading")
    .upsert({ class_id, ...weights });
  if (error) throw new Error(error.message);
}
export async function issueCertificate(input: {
  id: string;
  student_id: string;
  class_id: string;
  template_id: string;
  language_code: string;
  details: Record<string, string>;
}) {
  // The server replaces the serial, title, timestamp, issuer and scores.
  const { data, error } = await client()
    .from("certificates")
    .insert({ ...input, title: "", credential_code: "" })
    .select()
    .single();
  if (error) {
    // A lost response must not issue a second credential on retry.
    if (error.code === "23505") {
      const existing = await client().from("certificates").select().eq("id", input.id).single();
      if (existing.data) return existing.data as Certificate;
    }
    throw new Error(error.message);
  }
  return data as Certificate;
}
export async function createTemplate(input: Omit<Template, "id">) {
  const { error } = await client().from("certificate_templates").insert(input);
  if (error) throw new Error(error.message);
}
export async function revokeCertificate(id: string, reason: string) {
  const { data, error } = await client()
    .from("certificates")
    .update({ revoked_at: new Date().toISOString(), revocation_reason: reason })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Certificate could not be revoked.");
}
export async function eraseCertificate(id: string) {
  const { data, error } = await client().from("certificates").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Certificate could not be erased.");
}
export async function updateRequest(id: string, status: string, staff_note: string) {
  const { data, error } = await client()
    .from("examination_requests")
    .update({ status, staff_note })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Request could not be updated.");
}
export async function verifyCertificate(lookup: string): Promise<Certificate | null> {
  if (!supabase) throw new Error("Certificate verification is not configured.");
  const { data, error } = await supabase.rpc("verify_certificate", { lookup: lookup.trim() });
  if (error) throw new Error(error.message);
  return data;
}
export async function requestPapers(input: {
  lookup: string;
  requester_name: string;
  organization: string;
  email: string;
  purpose: string;
  papers: string[];
}) {
  if (!supabase) throw new Error("Paper requests are not configured.");
  const { data, error } = await supabase.rpc("request_examination_papers", input);
  if (error) throw new Error(error.message);
  return data as string;
}

export async function loadStudentAssessments(
  previewStudentId?: string,
  classIds?: string[],
): Promise<Assessment[]> {
  const records =
    classIds === undefined
      ? await loadAssessments(Boolean(previewStudentId))
      : await scopedAssessments(classIds, previewStudentId);
  // Staff keep their own session; use the existing staff-authorized read and
  // preserve the selected student's evaluation gates in the preview.
  return previewStudentId
    ? records.filter((record) => record.student_id === previewStudentId)
    : records;
}
async function scopedAssessments(
  classIds: string[],
  previewStudentId?: string,
): Promise<Assessment[]> {
  const { data, error } = await client().rpc("portal_course_assessments", {
    p_class_ids: classIds,
    p_preview_student: previewStudentId ?? null,
  });
  if (error) throw new Error(error.message);
  return data ?? [];
}
async function loadAssessments(staff: boolean): Promise<Assessment[]> {
  const all: Assessment[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client().rpc(
      staff ? "staff_course_assessments" : "student_course_assessments",
      { p_offset: offset },
    );
    if (error) throw new Error(error.message);
    const page = (data ?? []) as Assessment[];
    all.push(...page);
    if (page.length < 500) return all;
  }
}
export async function submitTeacherEvaluation(evaluation: TeacherEvaluationSubmission) {
  // The authenticated server records completion separately from anonymous answers.
  const { error } = await client().rpc("submit_teacher_evaluation", {
    p_class: evaluation.class_id,
    p_component: evaluation.component,
    p_attitude: evaluation.attitude,
    p_content: evaluation.content,
    p_methodology: evaluation.methodology,
    p_results: evaluation.results,
    p_liked: evaluation.liked,
    p_improvements: evaluation.improvements,
  });
  if (error) throw new Error(error.message);
}

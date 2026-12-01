import type { PortalReadScope } from "./course-platform/read-scope.ts";
import { loadStudentAssessments } from "./certificates/api";
import { labels, safeUrl, evaluationLocked, type Assessment } from "./certificates/domain";
import { allRows } from "./pagination";
import { portalRequestError } from "./request-error";
import { dateInZone, settingsOn, type ScheduleSeries } from "./schedule";
import { mapBillingAccount, type BillingAccountRow, type LessonCoverage } from "./billing";
import { notificationErrorMessage } from "./notification-schema";
import { latestPerformanceReports } from "./performance";
import type { MonthlyReportVersion } from "./notifications";
import { canUseSupabase, supabase } from "./supabase";
import { createInFlightRead } from "./in-flight-read.ts";
import {
  type AttendanceStatus,
  type ClassRecord,
  type CohortSubject,
  type LessonAttendanceRecord,
  type MonthlyClassworkRecord,
  type StudentRecord,
  type TeacherRecord,
  type TeachingAssignment,
  type UserRole,
} from "./portal-data";
import type {
  Announcement,
  HomeworkRecord,
  HomeworkStatus,
  LessonEarning,
  StudentBilling,
  StudentBillingSaveOptions,
  TeacherPaymentTerms,
} from "./portal-workflows";

type ClassRow = {
  learning_features?: ClassRecord["learningFeatures"];
  id: string;
  course_platform_id?: string | null;
  name: string;
  term: string | null;
  starts_on: string | null;
  ends_on: string | null;
  regular_ends_on: string | null;
  status: ClassRecord["status"];
  language: string;
  level: string;
  color: string | null;
  class_enrollments: { student_id: string; status: string }[];
  class_teachers: { teacher_id: string; status: string }[];
  class_subjects: {
    id: string;
    color: string | null;
    status: string;
    subject: { name: string } | null;
    teaching_assignments: {
      id: string;
      teacher_id: string | null;
      hourly_rate: number;
      status: TeachingAssignment["status"];
    }[];
    subject_schedule_slots: ScheduleSeries[];
  }[];
};

type AttendanceRegisterRow = {
  lesson_id: string;
  class_id: string;
  class_name: string;
  level: string;
  lesson_title: string;
  starts_at: string;
  duration_minutes: number;
  student_id: string;
  student_name: string;
  status: AttendanceStatus | null;
};

type MonthlyClassworkRow = {
  note?: string;
  submitted_at?: string | null;
  class_subject_id: string;
  student_id: string;
  period_start: string;
  score: number;
  class_subjects: { class_id: string } | null;
};

type StudentRow = {
  id: string;
  full_name: string;
  email: string;
  status: string;
  class_enrollments: { class_id: string; status: string; classes: { level: string } | null }[];
  billing_accounts: BillingAccountRow | BillingAccountRow[] | null;
  cohort_student_billing: BillingAccountRow[];
};

type TeacherRow = {
  id: string;
  full_name: string;
  email: string;
  status: string;
  class_teachers: { class_id: string; status: string }[];
};

type TeacherPaymentProfileRow = {
  teacher_id: string;
  next_pay_date: string | null;
  status: TeacherPaymentTerms["status"];
};

type TeacherCohortRateRow = {
  class_id: string;
  teacher_id: string;
  hourly_rate: number;
  currency: string;
};

type HomeworkRegisterRow = {
  lesson_id: string;
  class_id: string;
  class_name: string;
  class_subject_id: string;
  subject_name: string;
  starts_at: string;
  student_id: string;
  student_name: string;
  status: HomeworkStatus;
};

type AnnouncementRow = {
  id: string;
  audience: Announcement["audience"];
  title: string;
  body: string;
  author_name: string;
  published_at: string;
  class_id: string | null;
  classes: { name: string } | null;
};

type TeacherEarningRow = {
  teacher_id: string;
  teaching_assignment_id: string | null;
  rate_snapshot: number;
  currency: string;
  lessons: {
    id: string;
    class_id: string;
    class_subject_id: string | null;
    title: string;
    starts_at: string;
    duration_minutes: number;
    status: "scheduled" | "completed" | "cancelled";
    classes: { name: string } | null;
    class_subjects: { subject: { name: string } | null } | null;
  } | null;
};

export type StudentLesson = {
  id: string;
  classId: string;
  className: string;
  subjectName: string;
  title: string;
  startsAt: string;
  durationMinutes: number;
  meetingUrl?: string;
  status: "scheduled" | "completed" | "cancelled";
};

export type StudentPayment = {
  classId?: string | null;
  className?: string;
  id: string;
  amount: number;
  currency: string;
  description: string;
  paidAt: string;
};

export type StudentExamResult = {
  id: string;
  title: string;
  score: number | null;
  evaluationRequired?: boolean;
  component?: "midterm" | "final";
  fileUrl?: string;
  classId?: string;
  className: string;
};

export type StudentCertificate = {
  id: string;
  title: string;
  issuedAt: string;
  classId?: string | null;
  fileUrl?: string;
  className?: string;
};

export type StudentPortalData = {
  historyClasses?: { id: string; name: string; level: string; status: string }[];
  publishedReports?: MonthlyReportVersion[];
  courses?: import("./course-platform/api").CoursePortalSnapshot;
  classes: ClassRecord[];
  lessons: StudentLesson[];
  attendanceRecords: LessonAttendanceRecord[];
  homeworkRecords: HomeworkRecord[];
  performanceRecords: MonthlyClassworkRecord[];
  announcements: Announcement[];
  billing: StudentBilling | null;
  billings: StudentBilling[];
  payments: StudentPayment[];
  lessonCoverage: LessonCoverage[];
  exams: StudentExamResult[];
  certificates: StudentCertificate[];
};

function mapClassRows(classRows: ClassRow[]): ClassRecord[] {
  return classRows.map((row) => ({
    id: row.id,
    engineId: row.course_platform_id ?? undefined,
    learningFeatures: row.learning_features,
    name: row.name,
    term: row.term ?? "",
    startsOn: row.starts_on ?? "",
    endsOn: row.ends_on ?? "",
    regularEndsOn: row.regular_ends_on ?? "",
    status: row.status ?? "active",
    language: row.language,
    level: row.level,
    studentIds: (row.class_enrollments ?? [])
      .filter((membership) => membership.status === "active")
      .map((membership) => membership.student_id),
    teacherIds: (row.class_teachers ?? [])
      .filter((membership) => membership.status === "active")
      .map((membership) => membership.teacher_id),
    subjects: (row.class_subjects ?? [])
      .filter((subject) => subject.status === "active")
      .map((subject) => ({
        id: subject.id,
        name: subject.subject?.name ?? "Untitled subject",
        color: subject.color ?? row.color ?? "#74a9d8",
        assignments: (subject.teaching_assignments ?? [])
          .filter((assignment) => assignment.teacher_id !== null)
          .map((assignment) => ({
            id: assignment.id,
            teacherId: assignment.teacher_id!,
            hourlyRate: Number(assignment.hourly_rate),
            status: assignment.status,
          })),
        scheduleSlots: (subject.subject_schedule_slots ?? []).flatMap((slot) => {
          const day = dateInZone(new Date(), slot.timezone);
          const current = settingsOn(slot, day);
          if (
            current.paused ||
            (row.starts_on && day < row.starts_on) ||
            ((row.regular_ends_on || row.ends_on) && day > (row.regular_ends_on || row.ends_on!))
          )
            return [];
          return [
            {
              id: slot.id,
              subjectId: subject.id,
              teachingAssignmentId: current.teaching_assignment_id ?? undefined,
              dayOfWeek: current.day_of_week,
              startTime: current.starts_at.slice(0, 5),
              durationMinutes: current.duration_minutes,
              timezone: current.timezone,
              repeatWeeks: current.repeat_weeks,
            },
          ];
        }),
      })),
    hasSchedulePlan: (row.class_subjects ?? []).some(
      (subject) => subject.subject_schedule_slots?.length > 0,
    ),
    color: row.color ?? "#74a9d8",
  }));
}

export type ManagedAccountInput = {
  role: Extract<UserRole, "student" | "teacher">;
  fullName: string;
  email: string;
  password: string;
};

export type CohortDetailsInput = Pick<
  ClassRecord,
  "name" | "term" | "language" | "level" | "color" | "status"
>;

async function invokeManageUser(body: Record<string, unknown>) {
  const { data, error } = await supabase!.functions.invoke("manage-user", { body });
  if (error) {
    let message = error.message;
    try {
      const detail = await error.context?.json();
      if (detail?.error) message = detail.error;
    } catch {
      // Keep the transport error when there is no JSON response.
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function createManagedAccount(input: ManagedAccountInput) {
  if (!canUseSupabase() || !supabase) return { id: crypto.randomUUID() };
  const data = await invokeManageUser({ action: "create", ...input });
  return data.user as { id: string };
}

export async function updateManagedAccount(
  id: string,
  input: { fullName: string; email: string; password?: string; status?: string },
) {
  if (!canUseSupabase() || !supabase) return;
  await invokeManageUser({ action: "update", userId: id, ...input });
}

export async function archiveManagedTeacher(id: string) {
  if (!canUseSupabase() || !supabase) return;
  await invokeManageUser({ action: "archive", userId: id });
}

export async function deleteManagedAccount(id: string) {
  if (!canUseSupabase() || !supabase) return;
  await invokeManageUser({ action: "delete", userId: id });
}

export async function createClassRecord(input: CohortDetailsInput) {
  if (!canUseSupabase() || !supabase) return { id: crypto.randomUUID() };
  const { data, error } = await supabase
    .from("classes")
    .insert({
      name: input.name,
      term: input.term || null,
      language: input.language,
      level: input.level,
      status: input.status,
      is_active: input.status === "active",
      color: input.color,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function updateClassRecord(id: string, input: CohortDetailsInput) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase
    .from("classes")
    .update({
      name: input.name,
      term: input.term || null,
      language: input.language,
      level: input.level,
      status: input.status,
      is_active: input.status === "active",
      color: input.color,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function setCohortDates(cohortId: string, startsOn: string, endsOn: string) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.rpc("set_cohort_dates", {
    p_cohort: cohortId,
    p_starts_on: startsOn,
    p_ends_on: endsOn,
  });
  if (error) throw error;
}

export async function setClassStudentMembership(
  classId: string,
  studentId: string,
  active: boolean,
) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.rpc("set_class_student_membership", {
    p_class: classId,
    p_student: studentId,
    p_active: active,
  });
  if (error) throw error;
}

export async function setClassTeacherMembership(
  classId: string,
  teacherId: string,
  active: boolean,
) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.from("class_teachers").upsert(
    {
      class_id: classId,
      teacher_id: teacherId,
      status: active ? "active" : "paused",
      left_at: active ? null : new Date().toISOString(),
    },
    { onConflict: "class_id,teacher_id" },
  );
  if (error) throw error;
}

export async function createClassSubject(classId: string, subject: CohortSubject) {
  if (!canUseSupabase() || !supabase) return;
  const { data: subjectRow, error: subjectError } = await supabase
    .from("subjects")
    .upsert({ name: subject.name }, { onConflict: "name" })
    .select("id")
    .single();
  if (subjectError) throw subjectError;
  const { error } = await supabase.from("class_subjects").insert({
    id: subject.id,
    class_id: classId,
    subject_id: subjectRow.id,
    color: subject.color,
    status: "active",
  });
  if (error) throw error;
}

export async function archiveClassSubject(subjectId: string) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase
    .from("class_subjects")
    .update({ status: "archived" })
    .eq("id", subjectId);
  if (error) throw error;
}

export async function createTeachingAssignment(
  classSubjectId: string,
  assignment: TeachingAssignment,
) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.from("teaching_assignments").insert({
    id: assignment.id,
    class_subject_id: classSubjectId,
    teacher_id: assignment.teacherId,
    hourly_rate: assignment.hourlyRate,
    status: assignment.status,
  });
  if (error) throw error;
}

export async function updateTeachingAssignment(assignment: TeachingAssignment) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase
    .from("teaching_assignments")
    .update({
      hourly_rate: assignment.hourlyRate,
      status: assignment.status,
    })
    .eq("id", assignment.id);
  if (error) throw error;
}

export async function saveTeacherPaymentProfile(terms: TeacherPaymentTerms) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.rpc("save_teacher_cohort_payment_terms", {
    p_teacher: terms.teacherId,
    p_rates: terms.cohortRates,
    p_next_pay_date: terms.nextPayDate || null,
    p_status: terms.status,
  });
  if (error) throw error;
}

export async function saveStudentBilling(
  billing: StudentBilling,
  options: StudentBillingSaveOptions = { currencyScope: "future" },
): Promise<StudentBilling> {
  if (!canUseSupabase() || !supabase) return billing;
  if (!billing.classId) throw new Error("Choose a cohort before editing billing");
  const { error } = await supabase.rpc("save_scoped_cohort_student_billing", {
    p_class: billing.classId,
    p_student: billing.studentId,
    p_default: billing.defaultLessonPrice,
    p_discounted: billing.discountedLessonPrice,
    p_currency: billing.currency.trim(),
    p_scope: options.currencyScope,
    p_lesson_count: options.lessonCount ?? null,
  });
  if (error) throw error;
  return (await loadStudentBillingDetails(billing.studentId, billing.classId)).billing;
}

export type StudentBillingDetails = {
  billing: StudentBilling;
  unassignedPayments?: StudentPayment[];
  payments: StudentPayment[];
  lessons: LessonCoverage[];
};

export async function loadStudentBillingDetails(
  studentId: string,
  classId?: string,
): Promise<StudentBillingDetails> {
  if (!canUseSupabase() || !supabase) throw new Error("Billing is unavailable in this session");
  if (!classId) throw new Error("Choose a cohort to view billing");
  const [account, payments, lessons] = await Promise.all([
    supabase
      .from("cohort_student_billing")
      .select("*,classes(name)")
      .eq("student_id", studentId)
      .eq("class_id", classId ?? "")
      .single(),
    loadStudentPayments(studentId),
    loadLessonCoverage(studentId),
  ]);
  if (account.error) throw account.error;
  return {
    billing: mapBillingAccount(studentId, account.data),
    // Totals must include every allocation that consumed this shared wallet.
    payments: payments.filter(
      (payment) =>
        payment.currency.trim().toLowerCase() === account.data.currency.trim().toLowerCase(),
    ),
    lessons: lessons.filter(
      (lesson) =>
        lesson.currency.trim().toLowerCase() === account.data.currency.trim().toLowerCase(),
    ),
  };
}

export async function loadStudentPayments(studentId: string): Promise<StudentPayment[]> {
  if (!canUseSupabase() || !supabase) return [];
  const payments: StudentPayment[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .from("payments")
      .select("id,class_id,classes(name),amount,currency,description,paid_at")
      .eq("student_id", studentId)
      .order("paid_at", { ascending: false })
      .order("id")
      .range(offset, offset + 499);
    if (error) throw error;
    payments.push(
      ...(data ?? []).map((row) => ({
        id: row.id,
        classId: row.class_id,
        className: (row.classes as unknown as { name: string } | null)?.name,
        amount: Number(row.amount),
        currency: row.currency,
        description: row.description,
        paidAt: row.paid_at,
      })),
    );
    if (!data || data.length < 500) return payments;
  }
}

export async function loadLessonCoverage(studentId: string): Promise<LessonCoverage[]> {
  if (!canUseSupabase() || !supabase) return [];
  // Page explicitly: billing must not silently stop at the Data API's row limit.
  const rows: LessonCoverage[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .from("student_lesson_coverage")
      .select(
        "lesson_id,class_id,class_name,title,starts_at,currency,lesson_price,amount_paid,coverage_status",
      )
      .eq("student_id", studentId)
      .order("starts_at")
      .order("lesson_id")
      .range(offset, offset + 499);
    if (error) throw error;
    rows.push(
      ...(data ?? []).map((row) => ({
        lessonId: row.lesson_id,
        classId: row.class_id,
        className: row.class_name,
        title: row.title,
        startsAt: row.starts_at,
        currency: row.currency,
        lessonPrice: row.lesson_price === null ? null : Number(row.lesson_price),
        amountPaid: Number(row.amount_paid),
        status: row.coverage_status as LessonCoverage["status"],
      })),
    );
    if (!data || data.length < 500) return rows;
  }
}

export async function recordStudentPayment(studentId: string, payment: StudentPayment) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.from("payments").upsert(
    {
      id: payment.id,
      student_id: studentId,
      class_id: payment.classId,
      amount: payment.amount,
      currency: payment.currency,
      description: payment.description,
      paid_at: payment.paidAt,
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function saveAttendance(
  lessonId: string,
  statuses: Record<string, AttendanceStatus>,
  markedBy: string,
) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.from("attendance").upsert(
    Object.entries(statuses).map(([studentId, status]) => ({
      lesson_id: lessonId,
      student_id: studentId,
      status,
      marked_by: markedBy,
      marked_at: new Date().toISOString(),
    })),
    { onConflict: "lesson_id,student_id" },
  );
  if (error) throw error;
}

export async function saveMonthlyClasswork(
  _classId: string,
  subjectId: string,
  studentId: string,
  month: string,
  score: number,
  _updatedBy: string,
  note = "",
  submit = false,
) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.rpc("save_subject_evaluation", {
    p_subject: subjectId,
    p_student: studentId,
    p_period: `${month}-01`,
    p_score: score,
    p_note: note,
    p_submit: submit,
  });
  if (error) throw new Error(notificationErrorMessage(error));
}

export async function saveHomeworkStatuses(
  records: Array<Pick<HomeworkRecord, "lessonId" | "studentId" | "status">>,
  updatedBy: string,
) {
  if (!canUseSupabase() || !supabase) return;
  homeworkReads.invalidate();
  try {
    const { error } = await supabase.from("lesson_homework").upsert(
      records.map((record) => ({
        lesson_id: record.lessonId,
        student_id: record.studentId,
        status: record.status,
        updated_by: updatedBy,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "lesson_id,student_id" },
    );
    if (error) throw error;
  } finally {
    homeworkReads.invalidate();
  }
}

export async function publishAnnouncement(announcement: Announcement, authorId: string) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.from("announcements").insert({
    id: announcement.id,
    audience: announcement.audience,
    title: announcement.title,
    body: announcement.body,
    author_id: authorId,
    class_id: announcement.classId ?? null,
    published_at: announcement.createdAt,
  });
  if (error) throw error;
}

function mapAttendanceRows(rows: AttendanceRegisterRow[]): LessonAttendanceRecord[] {
  return rows.map((row) => ({
    lessonId: row.lesson_id,
    classId: row.class_id,
    className: row.class_name,
    level: row.level,
    lessonTitle: row.lesson_title,
    startsAt: row.starts_at,
    durationMinutes: row.duration_minutes,
    studentId: row.student_id,
    studentName: row.student_name,
    status: row.status,
  }));
}

function mapHomeworkRows(rows: HomeworkRegisterRow[]): HomeworkRecord[] {
  return rows.map((row) => ({
    id: `${row.lesson_id}-${row.student_id}`,
    lessonId: row.lesson_id,
    classId: row.class_id,
    className: row.class_name,
    subjectId: row.class_subject_id,
    subjectName: row.subject_name ?? "Lesson",
    startsAt: row.starts_at,
    studentId: row.student_id,
    studentName: row.student_name,
    status: row.status,
  }));
}

const homeworkReads = createInFlightRead<HomeworkRecord[]>();
export async function loadStaffHomework(
  scope: PortalReadScope = "history",
): Promise<HomeworkRecord[]> {
  if (!canUseSupabase() || !supabase) return [];
  const { data, error } = await supabase.auth.getSession();
  if (error) throw portalRequestError(error, "Session");
  if (!data.session) return readStaffHomework(scope);
  return structuredClone(
    await homeworkReads.read(`${data.session.access_token}/${scope}`, () =>
      readStaffHomework(scope),
    ),
  );
}
async function readStaffHomework(scope: PortalReadScope): Promise<HomeworkRecord[]> {
  // One JSON result preserves complete history without repeating the view's
  // RLS checks and sorting for every 500-row page.
  const { data, error } = await supabase!.rpc("staff_homework_history", {
    p_include_history: scope === "history",
  });
  if (error) throw portalRequestError(error, "Homework");
  if (!Array.isArray(data)) throw portalRequestError("Invalid homework response", "Homework");
  return mapHomeworkRows(data as HomeworkRegisterRow[]);
}

export async function loadStaffData(
  teachingOnly = false,
  { courseManaged = false, includeHomework = true, scope = "history" as PortalReadScope } = {},
) {
  if (!canUseSupabase() || !supabase) return null;
  // Managed portals obtain cohorts, attendance and finances from loadCourses().
  // Retain the full legacy loader for callers without that authoritative snapshot.
  const skipLegacyData = teachingOnly || courseManaged;
  const current = scope === "current";
  const directory = current
    ? await supabase.from("classes").select("id").eq("status", "active")
    : null;
  if (directory?.error) throw portalRequestError(directory.error, "Cohorts");
  const currentIds = (directory?.data ?? []).map((cohort) => cohort.id);
  const scopedRows = <T>(query: T, column = "class_id"): T =>
    current
      ? (query as unknown as { in: (column: string, values: string[]) => T }).in(column, currentIds)
      : query;
  const [
    classResponse,
    studentResponse,
    teacherResponse,
    attendanceResponse,
    classworkResponse,
    teacherPaymentResponse,
    teacherRateResponse,
    homeworkResponse,
    announcementResponse,
    earningResponse,
  ] = await Promise.all([
    skipLegacyData
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("classes")
          .select(
            "id,course_platform_id,learning_features,name,term,starts_on,ends_on,regular_ends_on,status,language,level,color,class_enrollments(student_id,status),class_teachers(teacher_id,status),class_subjects(id,color,status,subject:subjects(name),teaching_assignments(id,teacher_id,hourly_rate,status),subject_schedule_slots(id,class_id,class_subject_id,teaching_assignment_id,day_of_week,starts_at,duration_minutes,timezone,effective_from,effective_until,repeat_weeks,schedule_changes(id,revision,effective_from,effective_until,settings,reason,created_at)))",
          ),
    allRows(
      supabase
        .from("profiles")
        .select(
          skipLegacyData
            ? "id,full_name,email,status,class_enrollments(class_id,status,classes(level))"
            : "id,full_name,email,status,class_enrollments(class_id,status,classes(level)),billing_accounts(default_lesson_price,discounted_lesson_price,discount_percent,currency,paid_through,opening_paid_through),cohort_student_billing(class_id,class_name,classes(name),default_lesson_price,discounted_lesson_price,discount_percent,currency,paid_through,opening_paid_through)",
        )
        .eq("role", "student")
        .order("id"),
    ),
    allRows(
      supabase
        .from("profiles")
        .select("id,full_name,email,status,class_teachers(class_id,status)")
        .eq("role", "teacher")
        .neq("status", "archived")
        .order("id"),
    ),
    skipLegacyData
      ? Promise.resolve({ data: [], error: null })
      : allRows(
          supabase
            .from("lesson_attendance_register")
            .select(
              "lesson_id,class_id,class_name,level,lesson_title,starts_at,duration_minutes,student_id,student_name,status",
            )
            .order("starts_at", { ascending: false })
            .order("lesson_id")
            .order("student_id"),
        ),
    // Submission metadata is optional until the notification migration is applied.
    allRows(
      scopedRows(
        supabase.from("subject_performance").select("*,class_subjects!inner(class_id)"),
        "class_subjects.class_id",
      )
        .order("class_subject_id")
        .order("student_id")
        .order("period_start"),
    ),
    skipLegacyData
      ? Promise.resolve({ data: [], error: null })
      : supabase.from("teacher_payment_profiles").select("teacher_id,next_pay_date,status"),
    skipLegacyData
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("cohort_teacher_payment_rates")
          .select("class_id,teacher_id,hourly_rate,currency"),
    includeHomework
      ? supabase.rpc("staff_homework_history", { p_include_history: !current })
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("announcements")
      .select("id,audience,title,body,author_name,published_at,class_id,classes(name)")
      .order("published_at", { ascending: false })
      .or(
        current
          ? `class_id.is.null,class_id.in.(${currentIds.join(",") || "00000000-0000-0000-0000-000000000000"})`
          : "class_id.is.null,class_id.not.is.null",
      ),
    skipLegacyData
      ? Promise.resolve({ data: [], error: null })
      : allRows(
          supabase
            .from("lesson_teachers")
            .select(
              "teacher_id,teaching_assignment_id,rate_snapshot,currency,lessons!inner(id,class_id,class_subject_id,title,starts_at,duration_minutes,status,classes(name),class_subjects(subject:subjects(name)))",
            )
            .order("starts_at", { referencedTable: "lessons", ascending: false })
            .order("lesson_id")
            .order("teacher_id"),
        ),
  ]);
  const failure = [
    ["Cohorts", classResponse.error],
    ["Students", studentResponse.error],
    ["Teachers", teacherResponse.error],
    ["Attendance", attendanceResponse.error],
    ["Classwork", classworkResponse.error],
    ["Teacher payments", teacherPaymentResponse.error],
    ["Teacher rates", teacherRateResponse.error],
    ["Homework", homeworkResponse.error],
    ["Announcements", announcementResponse.error],
    ["Teacher earnings", earningResponse.error],
  ].find(([, error]) => error);
  if (failure) throw portalRequestError(failure[1], failure[0] as string);

  const classRows = (classResponse.data ?? []) as unknown as ClassRow[];
  const studentRows = (studentResponse.data ?? []) as unknown as StudentRow[];
  const teacherRows = (teacherResponse.data ?? []) as unknown as TeacherRow[];
  const attendanceRows = (attendanceResponse.data ?? []) as unknown as AttendanceRegisterRow[];
  const classworkRows = (classworkResponse.data ?? []) as unknown as MonthlyClassworkRow[];
  const teacherPaymentRows = (teacherPaymentResponse.data ??
    []) as unknown as TeacherPaymentProfileRow[];
  const teacherRateRows = (teacherRateResponse.data ?? []) as unknown as TeacherCohortRateRow[];
  const homeworkRows = (homeworkResponse.data ?? []) as unknown as HomeworkRegisterRow[];
  const announcementRows = (announcementResponse.data ?? []) as unknown as AnnouncementRow[];
  const earningRows = (earningResponse.data ?? []) as unknown as TeacherEarningRow[];

  const classes = mapClassRows(classRows);
  const students: StudentRecord[] = studentRows.map((row) => ({
    id: row.id,
    name: row.full_name,
    email: row.email,
    cohortIds: (row.class_enrollments ?? [])
      .filter((membership) => membership.status === "active")
      .map((membership) => membership.class_id),
    level:
      (row.class_enrollments ?? [])
        .filter((membership) => membership.status === "active")
        .map((membership) => membership.classes?.level)
        .filter(Boolean)
        .join(" · ") || "—",
    paidThrough: mapBillingAccount(row.id, row.billing_accounts).paidThrough || "Not set",
    status: row.status === "paused" ? "paused" : "active",
  }));
  const studentBilling = studentRows.flatMap((row) =>
    (row.cohort_student_billing ?? []).map((account) => mapBillingAccount(row.id, account)),
  );
  const teachers: TeacherRecord[] = teacherRows.map((row) => {
    const cohortIds = (row.class_teachers ?? [])
      .filter((membership) => membership.status === "active")
      .map((membership) => membership.class_id);
    return {
      id: row.id,
      name: row.full_name,
      email: row.email,
      cohortIds,
      classCount: cohortIds.length,
      status: row.status === "paused" ? "paused" : "active",
    };
  });
  const attendanceRecords = mapAttendanceRows(attendanceRows);
  const monthlyClasswork: MonthlyClassworkRecord[] = classworkRows.map((row) => ({
    classId: row.class_subjects?.class_id ?? "",
    subjectId: row.class_subject_id,
    studentId: row.student_id,
    month: row.period_start.slice(0, 7),
    score: Number(row.score),
    note: row.note ?? "",
    submittedAt: row.submitted_at ?? null,
  }));
  const teacherTerms: TeacherPaymentTerms[] = teachers.map((teacher) => {
    const paymentProfile = teacherPaymentRows.find((row) => row.teacher_id === teacher.id);
    const cohortRates = Object.fromEntries(
      teacherRateRows
        .filter((row) => row.teacher_id === teacher.id)
        .map((row) => [
          row.class_id,
          { amount: Number(row.hourly_rate), currency: row.currency ?? "USD" },
        ]),
    );
    return {
      teacherId: teacher.id,
      cohortRates,
      nextPayDate: paymentProfile?.next_pay_date ?? "",
      status: paymentProfile?.status ?? (teacher.status === "active" ? "active" : "on_hold"),
    };
  });
  const homeworkRecords = mapHomeworkRows(homeworkRows);
  const announcements: Announcement[] = announcementRows.map((row) => ({
    id: row.id,
    audience: row.audience,
    title: row.title,
    body: row.body,
    author: row.author_name,
    createdAt: row.published_at,
    classId: row.class_id ?? undefined,
    className: row.classes?.name ?? (row.audience === "students" ? "All students" : undefined),
  }));
  const lessonEarnings: LessonEarning[] = earningRows.flatMap((row) => {
    const lesson = row.lessons;
    if (!lesson) return [];
    const isPast =
      new Date(lesson.starts_at).getTime() + lesson.duration_minutes * 60_000 <= Date.now();
    const status: LessonEarning["status"] =
      lesson.status === "cancelled"
        ? "cancelled"
        : lesson.status === "completed" || isPast
          ? "earned"
          : "scheduled";
    return [
      {
        id: `${lesson.id}-${row.teacher_id}`,
        teacherId: row.teacher_id,
        classId: lesson.class_id,
        className: lesson.classes?.name ?? "Cohort",
        subjectId: lesson.class_subject_id ?? "",
        subjectName: lesson.class_subjects?.subject?.name ?? lesson.title,
        teachingAssignmentId: row.teaching_assignment_id ?? "",
        startsAt: lesson.starts_at,
        durationMinutes: lesson.duration_minutes,
        amount:
          status === "cancelled"
            ? 0
            : Math.round(Number(row.rate_snapshot) * (lesson.duration_minutes / 60) * 100) / 100,
        currency: row.currency,
        status,
      },
    ];
  });
  return {
    classes,
    students,
    teachers,
    attendanceRecords,
    monthlyClasswork,
    teacherTerms,
    studentBilling,
    homeworkRecords,
    announcements,
    lessonEarnings,
  };
}

export async function loadStudentData(
  studentId: string,
  teachingOnly = false,
  staffPreview = false,
  scope: PortalReadScope = "history",
  historyClassIds?: string[],
): Promise<StudentPortalData | null> {
  if (!canUseSupabase() || !supabase) return null;
  const current = scope === "current";
  const restricted = current || historyClassIds !== undefined;
  const directory = restricted
    ? await supabase.rpc("portal_student_history_directory", { p_student: studentId })
    : null;
  if (directory?.error) throw portalRequestError(directory.error, "Cohorts");
  const historyClasses = (directory?.data ?? []) as NonNullable<
    StudentPortalData["historyClasses"]
  >;
  const isUuid = (value: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  const currentIds = [
    ...new Set([
      ...historyClasses
        .filter((cohort) => cohort.status !== "finished" && cohort.status !== "archived")
        .map((cohort) => cohort.id),
      ...(current ? [] : (historyClassIds ?? []).filter(isUuid)),
    ]),
  ];
  const scopedRows = <T>(query: T, column = "class_id"): T =>
    restricted
      ? (query as unknown as { in: (column: string, values: string[]) => T }).in(column, currentIds)
      : query;
  const classSelect =
    "id,course_platform_id,learning_features,name,term,starts_on,ends_on,regular_ends_on,status,language,level,color,class_enrollments(student_id,status),class_teachers(teacher_id,status),class_subjects(id,color,status,subject:subjects(name),teaching_assignments(id,teacher_id,hourly_rate,status),subject_schedule_slots(id,class_id,class_subject_id,teaching_assignment_id,day_of_week,starts_at,duration_minutes,timezone,effective_from,effective_until,repeat_weeks,schedule_changes(id,revision,effective_from,effective_until,settings,reason,created_at)))";
  const [
    classResponse,
    lessonResponse,
    attendanceResponse,
    homeworkResponse,
    performanceResponse,
    announcementResponse,
    billingResponse,
    paymentResponse,
    examResponse,
    certificateResponse,
  ] = await Promise.all([
    teachingOnly
      ? Promise.resolve({ data: [], error: null })
      : supabase.from("classes").select(classSelect).order("name"),
    teachingOnly
      ? Promise.resolve({ data: [], error: null })
      : allRows(
          supabase
            .from("lessons")
            .select(
              "id,class_id,class_subject_id,title,starts_at,duration_minutes,meeting_url,status,classes(name),class_subjects(subject:subjects(name))",
            )
            .order("starts_at", { ascending: true })
            .order("id"),
        ),
    teachingOnly
      ? Promise.resolve({ data: [], error: null })
      : allRows(
          supabase
            .from("lesson_attendance_register")
            .select(
              "lesson_id,class_id,class_name,level,lesson_title,starts_at,duration_minutes,student_id,student_name,status",
            )
            .eq("student_id", studentId)
            .order("starts_at", { ascending: false })
            .order("lesson_id")
            .order("student_id"),
        ),
    allRows(
      scopedRows(
        supabase
          .from("lesson_homework_register")
          .select(
            "lesson_id,class_id,class_name,class_subject_id,subject_name,starts_at,student_id,student_name,status",
          ),
      )
        .eq("student_id", studentId)
        .order("starts_at", { ascending: false })
        .order("lesson_id")
        .order("student_id"),
    ),
    allRows(
      scopedRows(
        supabase
          .from("cohort_report_versions")
          .select("id,report_id,revision,snapshot,published_at,class_id,class_name"),
      )
        .eq("student_id", studentId)
        .order("report_id")
        .order("revision")
        .order("id"),
    ),
    supabase
      .from("announcements")
      .select("id,audience,title,body,author_name,published_at,class_id,classes(name)")
      .eq("audience", "students")
      .order("published_at", { ascending: false })
      .or(
        restricted
          ? `class_id.is.null,class_id.in.(${currentIds.join(",") || "00000000-0000-0000-0000-000000000000"})`
          : "class_id.is.null,class_id.not.is.null",
      ),
    teachingOnly
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("cohort_student_billing")
          .select(
            "student_id,class_id,class_name,classes(name),default_lesson_price,discounted_lesson_price,discount_percent,currency,paid_through,opening_paid_through",
          )
          .eq("student_id", studentId),
    teachingOnly ? Promise.resolve([]) : loadStudentPayments(studentId),
    (current
      ? Promise.resolve([])
      : loadStudentAssessments(
          staffPreview ? studentId : undefined,
          restricted ? currentIds : undefined,
        )
    ).then(
      (data) => ({ data, error: null }),
      (error: unknown) => ({ data: null, error }),
    ),
    current
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("certificates")
          .select("id,class_id,title,issued_at,file_url,classes(name)")
          .eq("student_id", studentId)
          .order("issued_at", { ascending: false })
          .or(
            restricted
              ? `class_id.is.null,class_id.in.(${currentIds.join(",") || "00000000-0000-0000-0000-000000000000"})`
              : "class_id.is.null,class_id.not.is.null",
          ),
  ]);
  const failure = [
    ["Cohorts", classResponse.error],
    ["Lessons", lessonResponse.error],
    ["Attendance", attendanceResponse.error],
    ["Homework", homeworkResponse.error],
    ["Monthly reports", performanceResponse.error],
    ["Announcements", announcementResponse.error],
    ["Billing", billingResponse.error],
    ["Assessments", examResponse.error],
    ["Certificates", certificateResponse.error],
  ].find(([, error]) => error);
  if (failure) throw portalRequestError(failure[1], failure[0] as string);

  const classes = mapClassRows((classResponse.data ?? []) as unknown as ClassRow[]);
  const attendanceRows = (attendanceResponse.data ?? []) as unknown as AttendanceRegisterRow[];
  const homeworkRows = (homeworkResponse.data ?? []) as unknown as HomeworkRegisterRow[];
  const performanceRows = (performanceResponse.data ?? []) as unknown as MonthlyReportVersion[];
  const announcementRows = (announcementResponse.data ?? []) as unknown as AnnouncementRow[];
  const lessons: StudentLesson[] = (lessonResponse.data ?? []).map((raw) => {
    const row = raw as unknown as {
      id: string;
      class_id: string;
      class_subject_id: string | null;
      title: string;
      starts_at: string;
      duration_minutes: number;
      meeting_url: string | null;
      status: StudentLesson["status"];
      classes: { name: string } | null;
      class_subjects: { subject: { name: string } | null } | null;
    };
    const isPast = new Date(row.starts_at).getTime() + row.duration_minutes * 60_000 <= Date.now();
    return {
      id: row.id,
      classId: row.class_id,
      className: row.classes?.name ?? "Class",
      subjectName: row.class_subjects?.subject?.name ?? row.title,
      title: row.title,
      startsAt: row.starts_at,
      durationMinutes: row.duration_minutes,
      meetingUrl: row.meeting_url ?? undefined,
      status: row.status === "scheduled" && isPast ? "completed" : row.status,
    };
  });
  const attendanceRecords = mapAttendanceRows(attendanceRows);
  const homeworkRecords = mapHomeworkRows(homeworkRows);
  const latestReports = latestPerformanceReports(performanceRows);
  const performanceRecords: MonthlyClassworkRecord[] = latestReports.flatMap((report) =>
    report.snapshot.subjects.map((subject) => ({
      classId: subject.class_id,
      subjectId: subject.subject_id,
      studentId,
      month: report.snapshot.month,
      score: Number(subject.score),
      note: subject.note,
      submittedAt: report.published_at,
    })),
  );
  const announcements: Announcement[] = announcementRows.map((row) => ({
    id: row.id,
    audience: row.audience,
    title: row.title,
    body: row.body,
    author: row.author_name,
    createdAt: row.published_at,
    classId: row.class_id ?? undefined,
    className: row.classes?.name ?? "All students",
  }));
  const billings = (billingResponse.data ?? []).map((row) =>
    mapBillingAccount(studentId, row as unknown as BillingAccountRow),
  );
  const billing = billings.length === 1 ? billings[0] : null;
  const lessonCoverage = teachingOnly ? [] : await loadLessonCoverage(studentId);
  const payments = paymentResponse;
  const exams: StudentExamResult[] = (examResponse.data ?? []).flatMap((raw) => {
    const row = raw as Assessment & {
      class_name?: string;
      class_enrollments?: { classes: { name: string } | null } | null;
    };
    return (["midterm", "final"] as const).flatMap((component) => {
      const value = row[`${component}_score`];
      const locked = evaluationLocked(row, component);
      if (!locked && (value === null || value === undefined || !Number.isFinite(Number(value))))
        return [];
      return [
        {
          id: `${row.class_id}:${component}`,
          title: labels[component],
          score: locked ? null : Number(value),
          evaluationRequired: locked,
          component,
          classId: row.class_id,
          className: row.class_name ?? row.class_enrollments?.classes?.name ?? "Class",
          fileUrl: locked ? undefined : safeUrl(row[`${component}_url`]),
        },
      ];
    });
  });
  const certificates: StudentCertificate[] = (certificateResponse.data ?? []).map((raw) => {
    const row = raw as unknown as {
      id: string;
      title: string;
      class_id: string | null;
      issued_at: string;
      file_url: string | null;
      classes: { name: string } | null;
    };
    return {
      id: row.id,
      title: row.title,
      issuedAt: row.issued_at,
      classId: row.class_id,
      fileUrl: row.file_url ?? undefined,
      className: row.classes?.name ?? undefined,
    };
  });
  return {
    historyClasses,
    classes,
    lessons,
    attendanceRecords,
    homeworkRecords,
    performanceRecords,
    publishedReports: performanceRows,
    announcements,
    billings,
    billing,
    payments,
    lessonCoverage,
    exams,
    certificates,
  };
}

export async function assignPaymentToCohort(paymentId: string, classId: string) {
  if (!canUseSupabase() || !supabase) throw new Error("Billing is unavailable in this session");
  const { error } = await supabase
    .from("payments")
    .update({ class_id: classId })
    .eq("id", paymentId)
    .is("class_id", null)
    .select("id")
    .single();
  if (error) throw error;
}

import { notificationErrorMessage } from "./notification-schema";
import { canUseSupabase, supabase } from "./supabase";

export type NotificationKind =
  | "announcement"
  | "monthly_report"
  | "homework"
  | "payment"
  | "teacher_evaluation"
  | "exam"
  | "certificate"
  | "schedule"
  | "attendance"
  | "earnings";
export type PortalLocation = {
  cohort?: string;
  evaluation?: "midterm" | "final";
  exam?: "midterm" | "final";
  course_name?: string;
  view?: string;
  report?: string;
  lesson?: string;
  announcement?: string;
  author_name?: string;
  notice?: string;
  paid_through?: string;
  due_date?: string;
  payment_state?: "coverage_ending" | "due_soon" | "overdue" | "received" | "refunded";
  amount?: number;
  currency?: string;
  lesson_starts_at?: string;
  new_lesson_starts_at?: string;
  lesson_subject?: string;
  homework_status?: "incomplete" | "poor" | "not_assigned";
  month?: string;
  subject_count?: number;
  withdrawn?: boolean;
  is_update?: boolean;
  schedule_action?: "cancelled" | "rescheduled" | "assigned";
  unmarked_count?: number;
  digest_date?: string;
  earning_action?: "approved" | "paid";
};
export type PortalNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  target: PortalLocation;
  created_at: string;
  read_at: string | null;
  resolved_at: string | null;
};
export const notificationLabels: Record<NotificationKind, string> = {
  announcement: "Announcements",
  monthly_report: "Monthly reports",
  homework: "Homework",
  payment: "Payments",
  teacher_evaluation: "Teacher evaluations",
  exam: "Exams",
  certificate: "Certificates",
  schedule: "Schedule",
  attendance: "Attendance",
  earnings: "Earnings",
};

export function notificationKindsForRole(role?: string): NotificationKind[] {
  if (role === "student") {
    return [
      "announcement",
      "monthly_report",
      "homework",
      "payment",
      "teacher_evaluation",
      "exam",
      "certificate",
      "schedule",
    ];
  }
  if (role === "teacher") {
    return ["announcement", "schedule", "attendance", "earnings"];
  }
  return ["announcement"];
}

export async function loadNotifications(
  options: { kind?: NotificationKind; unread?: boolean; page?: number; size?: number } = {},
) {
  if (!canUseSupabase() || !supabase) return { items: [] as PortalNotification[], total: 0 };
  const size = options.size ?? 20;
  const start = (options.page ?? 0) * size;
  let query = supabase
    .from("notifications")
    .select("id,kind,title,body,target,created_at,read_at,resolved_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + size - 1);
  if (options.kind) query = query.eq("kind", options.kind);
  if (options.unread) query = query.is("read_at", null).is("resolved_at", null);
  const { data, count, error } = await query;
  if (error) throw new Error(notificationErrorMessage(error));
  return { items: data as PortalNotification[], total: count ?? 0 };
}

export async function unreadNotificationCount() {
  if (!canUseSupabase() || !supabase) return 0;
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null)
    .is("resolved_at", null);
  if (error) throw new Error(notificationErrorMessage(error));
  return count ?? 0;
}

export async function markNotificationsRead(id?: string) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.rpc("mark_notifications_read", {
    p_id: id ?? null,
  });
  if (error) throw new Error(notificationErrorMessage(error));
}

export type ReportSubject = {
  subject_id: string;
  class_id: string;
  subject_name: string;
  class_name: string;
};
export type MonthlyReportVersion = {
  id: string;
  report_id: string;
  class_id?: string;
  class_name?: string;
  revision: number;
  published_at: string;
  snapshot: {
    withdrawn?: boolean;
    class_id?: string;
    class_name?: string;
    month: string;
    subjects: Array<ReportSubject & { score: number; note: string; teacher_name: string }>;
  };
};
export type ReportProgress = {
  class_id: string;
  class_name: string;
  student_id: string;
  student_name: string;
  report_id: string | null;
  revision: number;
  published_at: string | null;
  subjects: Array<ReportSubject & { submitted: boolean; can_edit: boolean }>;
  current_subjects: ReportSubject[];
};
export async function loadReportProgress(month: string): Promise<ReportProgress[]> {
  if (!canUseSupabase() || !supabase) return [];
  const { data, error } = await supabase.rpc("monthly_report_progress", {
    p_period: `${month}-01`,
  });
  if (error) throw new Error(notificationErrorMessage(error));
  return data ?? [];
}
export async function reconcileReport(report: string, subjects: string[], reason: string) {
  if (!canUseSupabase() || !supabase) return;
  const { error } = await supabase.rpc("reconcile_monthly_report", {
    p_report: report,
    p_subjects: subjects,
    p_reason: reason,
  });
  if (error) throw new Error(notificationErrorMessage(error));
}

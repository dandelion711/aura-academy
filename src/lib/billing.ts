/** Display only: billing always uses the exact student price. */
export function discountFromPrices(fullPrice: number, studentPrice: number) {
  if (!Number.isFinite(fullPrice) || !Number.isFinite(studentPrice) || fullPrice <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((fullPrice - studentPrice) * 100) / fullPrice)));
}

export type BillingStatus = "current" | "due_soon" | "overdue" | "not_set";

export function schoolDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dubai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** The latest month whose final day has passed in the school's timezone. */
export function latestCompletedSchoolMonth(now = new Date()) {
  const currentMonthStart = Date.parse(`${schoolDate(now).slice(0, 7)}-01T00:00:00Z`);
  return new Date(currentMonthStart - 1).toISOString().slice(0, 7);
}

export function billingStatus(
  paidThrough: string | null | undefined,
  now = new Date(),
): BillingStatus {
  if (!paidThrough || !/^\d{4}-\d{2}-\d{2}$/.test(paidThrough)) return "not_set";
  const coverage = Date.parse(`${paidThrough}T00:00:00Z`);
  if (!Number.isFinite(coverage) || new Date(coverage).toISOString().slice(0, 10) !== paidThrough)
    return "not_set";
  const days = Math.round((coverage - Date.parse(`${schoolDate(now)}T00:00:00Z`)) / 86_400_000);
  return days < 0 ? "overdue" : days <= 7 ? "due_soon" : "current";
}

/** PostgREST embeds the shared-primary-key relation as an object (older shapes used arrays). */
export type BillingAccountRow = {
  class_id?: string;
  class_name?: string;
  classes?: { name: string } | null;
  student_id?: string;
  default_lesson_price: number;
  discounted_lesson_price: number;
  discount_percent: number;
  currency: string;
  paid_through: string | null;
  opening_paid_through?: string | null;
};

export function mapBillingAccount(
  studentId: string,
  embedded: BillingAccountRow | BillingAccountRow[] | null | undefined,
) {
  const account = Array.isArray(embedded) ? embedded[0] : embedded;
  return {
    studentId,
    ...(account?.class_id
      ? { classId: account.class_id, className: account.class_name ?? account.classes?.name }
      : {}),
    defaultLessonPrice: Number(account?.default_lesson_price ?? 0),
    discountedLessonPrice: Number(account?.discounted_lesson_price ?? 0),
    discountPercent: discountFromPrices(
      Number(account?.default_lesson_price ?? 0),
      Number(account?.discounted_lesson_price ?? 0),
    ),
    currency: account?.currency ?? "USD",
    paidThrough: account?.paid_through ?? "",
    openingPaidThrough: account?.opening_paid_through ?? "",
    status: billingStatus(account?.paid_through),
  };
}

export type LessonCoverage = {
  classId?: string;
  lessonId: string;
  className: string;
  title: string;
  startsAt: string;
  currency: string;
  lessonPrice: number | null;
  amountPaid: number;
  status:
    | "paid"
    | "partial"
    | "unpaid"
    | "cancelled"
    | "excused"
    | "opening_coverage"
    | "price_not_set";
};

export function coverageSummary(
  lessons: LessonCoverage[],
  payments: { amount: number }[],
  now = new Date(),
) {
  const cents = (value: number) => Math.round(value * 100);
  const received = payments.reduce((sum, payment) => sum + cents(payment.amount), 0);
  const allocated = lessons.reduce((sum, lesson) => sum + cents(lesson.amountPaid), 0);
  const outstanding = lessons
    .filter(
      (lesson) =>
        Date.parse(lesson.startsAt) <= now.getTime() &&
        (lesson.status === "partial" || lesson.status === "unpaid"),
    )
    .reduce((sum, lesson) => sum + cents(lesson.lessonPrice ?? 0) - cents(lesson.amountPaid), 0);
  return {
    totalPaid: received / 100,
    credit: Math.max(0, received - allocated) / 100,
    outstanding: outstanding / 100,
    coveredLessons: lessons.filter(
      (lesson) => lesson.status === "paid" || lesson.status === "opening_coverage",
    ).length,
  };
}

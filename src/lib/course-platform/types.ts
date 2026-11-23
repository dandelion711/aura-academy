import type { CohortStatus } from "../cohort-status.ts";
import { isSupportedCurrency } from "./currencies.ts";
import type { LearningFeatures } from "./learning-features.ts";

/** Shared by the authenticated server and its acceptance tests. Money is in minor units. */
export type Money = { amount: number; currency: string };
export type Period = { from: string; until: string | null; followsCourseStart?: boolean };
export type Course = {
  /** Read-only currency hint for payment forms when tuition terms are hidden. */
  defaultCurrency?: string;
  learningFeatures?: LearningFeatures;
  createdBy?: string;
  /** Explicit admin-controlled management access, separate from teaching assignments. */
  managerIds?: string[];
  /** Optional for historical courses; new guided setups require an explicit choice. */
  languageCode?: string;
  level?: string;
  color?: string;
  id: string;
  name: string;
  start: string;
  end: string | null;
  timezone: string;
  status: CohortStatus;
  endRule: "date" | "sessions" | "minutes";
  target: number;
  subjects: { id: string; name: string }[];
  dueDays: number;
  payExcusedStudents?: boolean;
};
export type Plan = Period & {
  displayTimezone?: string;
  id: string;
  series: string;
  courseId: string;
  subjectId: string;
  days: number[];
  time: string;
  minutes: number;
  timezone: string;
  every: number;
  anchor: string;
  anchorFollowsCourseStart?: boolean;
  temporary: boolean;
  paused: boolean;
  teachers: string[];
  resourceId: string | null;
};
export type Session = {
  anchorDate?: string;
  id: string;
  courseId: string;
  subjectId: string;
  series: string | null;
  date: string;
  startsAt: string;
  timezone: string;
  minutes: number;
  actualMinutes: number | null;
  teachers: string[];
  resourceId: string | null;
  status: "planned" | "delivered" | "cancelled";
  exception: boolean;
  /** A permanent cancellation consumes its timetable slot without a successor. */
  cancelledWithoutReplacement?: boolean;
  predecessors: string[];
  studentCharge: boolean;
  teacherPay: boolean;
  attendancePayFactor?: number;
  reason: string;
  attendance?: Record<
    string,
    { status: "present" | "late" | "absent" | "excused"; charge: boolean }
  >;
  teacherMinutes?: Record<string, number>;
};
export type Enrollment = Period & {
  id: string;
  courseId: string;
  studentId: string;
  pauses: Period[];
};
export type Tuition = Period &
  Money & {
    id: string;
    courseId: string;
    studentId: string | null;
    subjectId: string | null;
    basis: "lesson" | "hour" | "course" | "package" | "month";
    units: number;
    /** Exact discounted price per purchase unit. Legacy discounts remain readable. */
    discountedAmount?: number;
    percentOff: number;
    fixedOff: number;
    retired?: boolean;
  };
export type Obligation = Money & {
  billingPeriod?: Period;
  id: string;
  courseId: string;
  studentId: string;
  sessionIds: string[];
  date: string;
  due: string;
  committed: boolean;
  termId: string;
  override: Money | null;
  active: boolean;
  invoice: string | null;
  adjustment: number;
  retired?: boolean;
  basis?: Tuition["basis"];
};
export type Leg = Money & { courseId: string; studentId: string };
export type FinancialEvent = {
  id: string;
  kind: "receipt" | "refund" | "reversal" | "chargeback" | "transfer" | "opening";
  date: string;
  amount: number;
  currency: string;
  payer: string;
  reference: string;
  source: string | null;
  status: "pending" | "settled" | "failed";
  legs: Leg[];
  reason: string;
};
export type Rate = Period &
  Money & {
    id: string;
    courseId: string;
    teacherId: string;
    basis: "hour" | "lesson" | "share";
    minimum: number;
    extra: number;
  };
export type Earning = Money & {
  id: string;
  courseId: string;
  sessionId: string;
  teacherId: string;
  committed: boolean;
  paid: number;
  adjustment: number;
  approved: boolean;
  agreed?: boolean;
  recovered?: number;
  attendanceDeduction?: number;
  cancellationDeduction?: number;
};
export type Resource = { id: string; name: string; capacity: number; bufferMinutes: number };
// Open command bag validated per command type by applyOne() and assertTeacherCommand().
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CommandData = Record<string, any>;
export type Command = {
  id: string;
  type: string;
  courseId?: string;
  reason: string;
  data: CommandData;
};
export type State = {
  revision: number;
  courses: Course[];
  plans: Plan[];
  sessions: Session[];
  enrollments: Enrollment[];
  terms: Tuition[];
  obligations: Obligation[];
  events: FinancialEvent[];
  rates: Rate[];
  earnings: Earning[];
  resources: Resource[];
  closedThrough: string | null;
  audit: { id: string; actor: string; at: string; command: Command }[];
  drafts: { id: string; actor: string; revision: number; commands: Command[] }[];
  outbox: {
    id: string;
    courseId: string;
    revision: number;
    status: "pending" | "delivered" | "superseded";
    attempts: number;
    studentIds?: string[];
    teacherIds?: string[];
  }[];
};
export type AccountSummary = {
  courseId: string;
  studentId: string;
  currency: string;
  received: number;
  allocated: number;
  credit: number;
  accountFunds: number;
  sharedCredit?: number;
  sharedAccountFunds?: number;
  outstanding: number;
  dueNow: number;
  paidThrough: string | null;
  nextUnpaid: string | null;
  status: "current" | "overdue" | "not_set";
  coverage: { id: string; amount: number; paid: number; remaining: number }[];
};

export const emptyState = (): State => ({
  revision: 0,
  courses: [],
  plans: [],
  sessions: [],
  enrollments: [],
  terms: [],
  obligations: [],
  events: [],
  rates: [],
  earnings: [],
  resources: [],
  closedThrough: null,
  audit: [],
  drafts: [],
  outbox: [],
});

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(value);
}

export function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function money(m: Money) {
  requireValue(
    Number.isSafeInteger(m.amount) && m.amount >= 0 && m.amount <= 100000000000,
    "Enter a nonnegative amount in minor currency units",
  );
  requireValue(isSupportedCurrency(m.currency), "Choose a supported currency");
}

export function byId<T extends { id: string }>(rows: T[], id: string): T {
  const row = rows.find((x) => x.id === id);
  requireValue(row, "The selected record no longer exists");
  return row;
}

export function course(s: State, id: string) {
  return byId(s.courses, id);
}

export function unique<T extends { id: string }>(rows: T[], row: T) {
  requireValue(!rows.some((x) => x.id === row.id), "This record already exists");
  rows.push(row);
}

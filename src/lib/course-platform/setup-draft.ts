import type { CohortSetupDraft } from "./cohort-setup.ts";

export type SetupPayload = {
  schemaVersion: 1;
  draft: CohortSetupDraft;
  reviewedAt: string | null;
  studentAccount: { name: string; email: string };
};

export type SetupSnapshot = { payload: SetupPayload; step: number };
export type SavedSetupDraft = SetupSnapshot & {
  id: string;
  owner_id: string;
  version: number;
  updated_at: string;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isoDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const endRules = new Set(["date", "sessions", "minutes"] as const);
const tuitionBases = new Set(["lesson", "hour", "month", "course", "package"] as const);
const rateBases = new Set(["hour", "lesson"] as const);
const draftStatuses = new Set(["draft", "active"] as const);
const learningFeatureKeys = new Set(["classwork", "homework", "attendance", "exams"]);

function obj(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(`Invalid ${label}`);
  return value as Record<string, unknown>;
}
function str(value: unknown, label: string): string {
  if (typeof value !== "string") throw new Error(`Invalid ${label}`);
  return value;
}
function optStr(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  return str(value, label);
}
function bool(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") throw new Error(`Invalid ${label}`);
  return value;
}
function oneOf<T extends string>(value: unknown, allowed: ReadonlySet<T>, label: string): T {
  if (typeof value !== "string" || !allowed.has(value as T)) throw new Error(`Invalid ${label}`);
  return value as T;
}

// Explicit fields keep session-only passwords, login links and review tokens out of storage.
function parseSetupPayload(input: unknown): SetupPayload {
  const root = obj(input, "setup payload");
  if (root.schemaVersion !== 1) throw new Error("Unsupported setup schema version");
  const d = obj(root.draft, "draft");
  const id = str(d.id, "draft.id");
  if (!uuidPattern.test(id)) throw new Error("Invalid draft.id");

  let learningFeatures = { classwork: true, homework: true, attendance: true, exams: true };
  if (d.learningFeatures !== undefined) {
    const lf = obj(d.learningFeatures, "draft.learningFeatures");
    if (Object.keys(lf).some((key) => !learningFeatureKeys.has(key)))
      throw new Error("Invalid draft.learningFeatures");
    learningFeatures = {
      classwork: bool(lf.classwork, "learningFeatures.classwork"),
      homework: bool(lf.homework, "learningFeatures.homework"),
      attendance: bool(lf.attendance, "learningFeatures.attendance"),
      exams: bool(lf.exams, "learningFeatures.exams"),
    };
  }

  if (!Array.isArray(d.timetables)) throw new Error("Invalid draft.timetables");
  const timetables = d.timetables.map((entry) => {
    const row = obj(entry, "timetable");
    if (!Array.isArray(row.days) || row.days.some((day) => typeof day !== "number"))
      throw new Error("Invalid timetable.days");
    if (!Array.isArray(row.teachers) || row.teachers.some((t) => typeof t !== "string"))
      throw new Error("Invalid timetable.teachers");
    return {
      id: str(row.id, "timetable.id"),
      subject: str(row.subject, "timetable.subject"),
      days: [...(row.days as number[])],
      time: str(row.time, "timetable.time"),
      minutes: str(row.minutes, "timetable.minutes"),
      every: str(row.every, "timetable.every"),
      from: str(row.from, "timetable.from"),
      end: str(row.end, "timetable.end"),
      timezone: str(row.timezone, "timetable.timezone"),
      teachers: [...(row.teachers as string[])],
    };
  });

  if (!Array.isArray(d.students)) throw new Error("Invalid draft.students");
  const students = d.students.map((entry) => {
    const row = obj(entry, "student");
    const email = optStr(row.email, "student.email");
    const status = optStr(row.status, "student.status");
    return {
      id: str(row.id, "student.id"),
      name: str(row.name, "student.name"),
      ...(email !== undefined ? { email } : {}),
      ...(status !== undefined ? { status } : {}),
      from: str(row.from, "student.from"),
      amount: str(row.amount, "student.amount"),
      paid: str(row.paid, "student.paid"),
      paymentDate: str(row.paymentDate, "student.paymentDate"),
      reference: str(row.reference, "student.reference"),
    };
  });

  const rawRates = obj(d.rates, "draft.rates");
  const rates: CohortSetupDraft["rates"] = {};
  for (const [teacherId, entry] of Object.entries(rawRates)) {
    const row = obj(entry, "rate");
    rates[teacherId] = {
      amount: str(row.amount, "rate.amount"),
      currency: str(row.currency, "rate.currency"),
      basis: oneOf(row.basis, rateBases, "rate.basis"),
    };
  }

  let reviewedAt: string | null = null;
  if (root.reviewedAt !== null) {
    const value = str(root.reviewedAt, "reviewedAt");
    if (!isoDateTimePattern.test(value) || !Number.isFinite(Date.parse(value)))
      throw new Error("Invalid reviewedAt");
    reviewedAt = value;
  }

  const account = obj(root.studentAccount, "studentAccount");
  return {
    schemaVersion: 1,
    draft: {
      id,
      name: str(d.name, "draft.name"),
      level: str(d.level, "draft.level"),
      languageCode: str(d.languageCode, "draft.languageCode"),
      color: str(d.color, "draft.color"),
      start: str(d.start, "draft.start"),
      end: str(d.end, "draft.end"),
      endRule: oneOf(d.endRule, endRules, "draft.endRule"),
      target: str(d.target, "draft.target"),
      payExcusedStudents: bool(d.payExcusedStudents, "draft.payExcusedStudents"),
      learningFeatures,
      timezone: str(d.timezone, "draft.timezone"),
      timetables,
      students,
      currency: str(d.currency, "draft.currency"),
      amount: str(d.amount, "draft.amount"),
      basis: oneOf(d.basis, tuitionBases, "draft.basis"),
      units: str(d.units, "draft.units"),
      dueDays: str(d.dueDays, "draft.dueDays"),
      rates,
      status: oneOf(d.status, draftStatuses, "draft.status"),
    },
    reviewedAt,
    studentAccount: {
      name: str(account.name, "studentAccount.name"),
      email: str(account.email, "studentAccount.email"),
    },
  };
}

export const setupPayloadSchema = { parse: parseSetupPayload };

export function setupSnapshot(
  draft: CohortSetupDraft,
  step: number,
  reviewedAt: string | null,
  studentAccount: { name: string; email: string },
): SetupSnapshot {
  return {
    payload: setupPayloadSchema.parse({ schemaVersion: 1, draft, reviewedAt, studentAccount }),
    step,
  };
}

/** Postgres jsonb may reorder object keys; array order still carries form meaning. */
export function setupSnapshotKey(snapshot: SetupSnapshot) {
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, item]) => [key, canonical(item)]),
      );
    return value;
  };
  return JSON.stringify(canonical(snapshot));
}

/** Coalesce edits during a request, serialize writes, and retain the latest edit after failures. */
export function createSetupSaveQueue<T>(write: (value: T) => Promise<void>) {
  let pending: T | undefined;
  let running: Promise<void> | null = null;
  let stopped = false;
  const flush = (): Promise<void> => {
    if (running) return running;
    if (stopped || pending === undefined) return Promise.resolve();
    running = (async () => {
      while (!stopped && pending !== undefined) {
        const value = pending;
        pending = undefined;
        try {
          await write(value);
        } catch (failure) {
          pending ??= value;
          throw failure;
        }
      }
    })().finally(() => {
      running = null;
    });
    return running;
  };
  return {
    enqueue(value: T) {
      if (!stopped) pending = value;
    },
    flush,
    stop() {
      stopped = true;
      pending = undefined;
    },
  };
}

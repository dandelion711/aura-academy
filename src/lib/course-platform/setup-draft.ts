import { z } from "zod";
import type { CohortSetupDraft } from "./cohort-setup.ts";

// Explicit fields keep session-only passwords, login links and review tokens out of storage.
const person = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().optional(),
  status: z.string().optional(),
});
const draftSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  level: z.string(),
  languageCode: z.string(),
  color: z.string(),
  start: z.string(),
  end: z.string(),
  endRule: z.enum(["date", "sessions", "minutes"]),
  target: z.string(),
  payExcusedStudents: z.boolean(),
  learningFeatures: z
    .object({
      classwork: z.boolean(),
      homework: z.boolean(),
      attendance: z.boolean(),
      exams: z.boolean(),
    })
    .strict()
    .default({ classwork: true, homework: true, attendance: true, exams: true }),
  timezone: z.string(),
  timetables: z.array(
    z.object({
      id: z.string(),
      subject: z.string(),
      days: z.array(z.number()),
      time: z.string(),
      minutes: z.string(),
      every: z.string(),
      from: z.string(),
      end: z.string(),
      timezone: z.string(),
      teachers: z.array(z.string()),
    }),
  ),
  students: z.array(
    person.extend({
      from: z.string(),
      amount: z.string(),
      paid: z.string(),
      paymentDate: z.string(),
      reference: z.string(),
    }),
  ),
  currency: z.string(),
  amount: z.string(),
  basis: z.enum(["lesson", "hour", "month", "course", "package"]),
  units: z.string(),
  dueDays: z.string(),
  rates: z.record(
    z.object({ amount: z.string(), currency: z.string(), basis: z.enum(["hour", "lesson"]) }),
  ),
  status: z.enum(["draft", "active"]),
});
export const setupPayloadSchema = z.object({
  schemaVersion: z.literal(1),
  draft: draftSchema,
  reviewedAt: z.string().datetime().nullable(),
  studentAccount: z.object({ name: z.string(), email: z.string() }),
});
export type SetupSnapshot = { payload: z.infer<typeof setupPayloadSchema>; step: number };
export type SavedSetupDraft = SetupSnapshot & {
  id: string;
  owner_id: string;
  version: number;
  updated_at: string;
};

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

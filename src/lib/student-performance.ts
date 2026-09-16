import type { AttendanceStatus } from "./portal-data";

type AttendanceRecord = {
  startsAt: string;
  status: AttendanceStatus | null;
};

/** A late arrival counts as one missed lesson and an absence counts as two. */
export function weightedAttendanceRate(records: AttendanceRecord[], now = Date.now()) {
  const marked = records.filter((record) => record.status && Date.parse(record.startsAt) <= now);
  if (!marked.length) return 100;
  const missed = marked.reduce(
    (total, record) => total + (record.status === "late" ? 1 : record.status === "absent" ? 2 : 0),
    0,
  );
  return Math.max(0, Math.round(((marked.length - missed) / marked.length) * 100));
}

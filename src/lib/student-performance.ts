import type { AttendanceStatus } from "./portal-data";

type AttendanceRecord = {
  startsAt: string;
  status: AttendanceStatus | null;
  lessonStatus?: "scheduled" | "completed" | "cancelled";
};

/** All scheduled lessons count; past late/absent marks deduct one/two lessons. */
export function weightedAttendanceRate(records: AttendanceRecord[], now = Date.now()) {
  const lessons = records.filter((record) => record.lessonStatus !== "cancelled");
  if (!lessons.length) return 100;
  const marked = lessons.filter((record) => Date.parse(record.startsAt) <= now);
  const missed = marked.reduce(
    (total, record) => total + (record.status === "late" ? 1 : record.status === "absent" ? 2 : 0),
    0,
  );
  return Math.max(0, Math.round(((lessons.length - missed) / lessons.length) * 100));
}

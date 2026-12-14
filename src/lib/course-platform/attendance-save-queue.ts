import type { AttendanceStatus } from "../portal-data";

export type AttendanceMark = {
  lessonId: string;
  studentId: string;
  status: AttendanceStatus;
};

type PendingMark = {
  mark: AttendanceMark;
  resolve: () => void;
  reject: (error: unknown) => void;
};

// Keep transactions sequential, but share one transaction between pending marks
// for a lesson. Each caller stays pending until its own batch has committed.
export function createAttendanceSaveQueue(
  save: (marks: AttendanceMark[]) => Promise<void>,
  delayMs = 150,
) {
  let pending: PendingMark[] = [];
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = async () => {
    timer = undefined;
    running = true;
    try {
      while (pending.length) {
        const lessonId = pending[0].mark.lessonId;
        // The course engine accepts at most 250 commands per transaction.
        const batch = pending.filter((item) => item.mark.lessonId === lessonId).slice(0, 250);
        const selected = new Set(batch);
        pending = pending.filter((item) => !selected.has(item));
        const deduped = new Map<string, AttendanceMark>();
        for (const item of batch) deduped.set(item.mark.studentId, item.mark);
        try {
          await save([...deduped.values()]);
          batch.forEach((item) => item.resolve());
        } catch (error) {
          batch.forEach((item) => item.reject(error));
        }
      }
    } finally {
      running = false;
    }
  };

  return (mark: AttendanceMark): Promise<void> =>
    new Promise((resolve, reject) => {
      pending.push({ mark, resolve, reject });
      if (!running && timer === undefined) timer = setTimeout(() => void flush(), delayMs);
    });
}

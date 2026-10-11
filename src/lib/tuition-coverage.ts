import type { CoursePortalSnapshot } from "./course-platform/api";
import { dateInZone } from "./schedule.ts";

export type BillingAccount = CoursePortalSnapshot["balances"][number];
export type CoverageRecord = {
  key: string;
  obligationId: string;
  date: string;
  startsAt: string | null;
  status: "covered" | "partial" | "uncovered";
  subject: string;
  basis: string;
  coverage: BillingAccount["coverage"][number];
};
export function tuitionCoverageRecords(
  snapshot: CoursePortalSnapshot,
  account: BillingAccount,
  displayZone: string,
): CoverageRecord[] {
  const course = snapshot.state.courses.find((item) => item.id === account.courseId);
  return account.coverage.flatMap((coverage) => {
    const obligation = snapshot.state.obligations.find((item) => item.id === coverage.id);
    if (!obligation) return [];
    const sessions = obligation.sessionIds
      .map((id) => snapshot.state.sessions.find((session) => session.id === id))
      .filter(
        (session) =>
          session &&
          session.status !== "cancelled" &&
          session.studentCharge &&
          session.attendance?.[account.studentId]?.charge !== false,
      );
    const occurrences = obligation.sessionIds.length
      ? sessions.map((session) => ({ date: session!.date, session: session! }))
      : [{ date: obligation.date, session: null }];
    const status =
      coverage.remaining === 0 ? "covered" : coverage.paid > 0 ? "partial" : "uncovered";
    return occurrences.map((occurrence) => {
      const subject = occurrence.session
        ? course?.subjects.find((item) => item.id === occurrence.session!.subjectId)?.name
        : null;
      return {
        key: `${coverage.id}/${occurrence.session?.id ?? occurrence.date}`,
        obligationId: coverage.id,
        date: occurrence.session
          ? dateInZone(new Date(occurrence.session.startsAt), displayZone)
          : occurrence.date,
        startsAt: occurrence.session?.startsAt ?? null,
        status,
        subject: subject ?? `${obligation.basis ?? "Lesson"} tuition`,
        basis: obligation.basis ?? "lesson",
        coverage,
      };
    });
  });
}

export function tuitionCoverageSummary(
  snapshot: CoursePortalSnapshot,
  account: BillingAccount,
  displayZone: string,
  records = tuitionCoverageRecords(snapshot, account, displayZone),
) {
  const continuouslyCovered = new Set<string>();
  for (const coverage of account.coverage) {
    if (coverage.remaining > 0) break;
    continuouslyCovered.add(coverage.id);
  }
  const lastCoveredLesson = records
    .filter((record) => record.startsAt && continuouslyCovered.has(record.obligationId))
    .sort((a, b) => (a.startsAt ?? a.date).localeCompare(b.startsAt ?? b.date))
    .at(-1);
  return { lastCoveredLesson, coveredThrough: lastCoveredLesson?.date ?? account.paidThrough };
}

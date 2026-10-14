import { usePortalI18n } from "@/i18n/PortalI18n";
import { CalendarDays } from "lucide-react";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import type { Command } from "@/lib/course-platform/domain";
import { CourseLessonCancellation } from "./CourseLessonCancellation";
import { ExpandableDataSection } from "./ExpandableDataSection";

export function CourseLessonSchedule({
  snapshot,
  courseId,
  onReview,
}: {
  snapshot: CoursePortalSnapshot;
  courseId: string;
  onReview: (commands: Command[]) => Promise<void>;
}) {
  const { tr, intlLocale } = usePortalI18n();

  const lessons = snapshot.state.sessions
    .filter((l) => l.courseId === courseId)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const upcoming = lessons.filter(
    (l) => l.status === "planned" && Date.parse(l.startsAt) > Date.now(),
  );
  const history = lessons.filter((l) => !upcoming.includes(l)).reverse();
  const rows = [...upcoming, ...history];
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <CalendarDays className="h-5 w-5 text-sky-700" />
        <div>
          <h2 className="font-semibold">{tr("Class schedule")}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {tr("Times shown in")} {Intl.DateTimeFormat().resolvedOptions().timeZone}
            {tr(". Replacements are listed individually.")}
          </p>
        </div>
      </div>
      <ExpandableDataSection
        title={tr("Lessons")}
        total={rows.length}
        initialCount={10}
        renderContent={(count) => (
          <div>
            {rows.slice(0, count).map((l) => (
              <div
                data-record-reveal
                key={l.id}
                className="flex flex-wrap justify-between gap-3 border-b border-slate-100 py-4 last:border-0"
              >
                <div>
                  <p className="text-sm font-medium">
                    {snapshot.state.courses
                      .find((c) => c.id === courseId)
                      ?.subjects.find((s) => s.id === l.subjectId)?.name ?? tr("Lesson")}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(l.startsAt).toLocaleString(intlLocale, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZoneName: "short",
                    })}{" "}
                    · {l.minutes} {tr("min")}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {l.teachers
                      .map((id) => snapshot.people?.find((p) => p.id === id)?.name ?? tr("Teacher"))
                      .join(", ")}
                  </p>
                </div>
                <span className="h-fit rounded-full bg-slate-100 px-3 py-1 text-xs capitalize">
                  {l.status === "planned"
                    ? tr("Scheduled")
                    : l.status === "delivered"
                      ? tr("Completed")
                      : tr("Cancelled")}
                  {l.predecessors.length > 0 ? tr(" · Replacement") : ""}
                </span>
              </div>
            ))}
            {!rows.length && (
              <p className="py-4 text-sm text-slate-500">{tr("No lessons scheduled yet.")}</p>
            )}
          </div>
        )}
      />
      <CourseLessonCancellation snapshot={snapshot} courseId={courseId} onReview={onReview} />
    </div>
  );
}

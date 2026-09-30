import { usePortalI18n } from "@/i18n/PortalI18n";
import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import type { Command } from "@/lib/course-platform/domain";
import { toast } from "sonner";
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

  const [reason, setReason] = useState("");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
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
      {upcoming.length > 0 && (
        <form
          className="portal-card space-y-4 rounded-[26px] p-5 sm:p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await onReview([
                {
                  id: crypto.randomUUID(),
                  type: "session.cancel_replace",
                  courseId,
                  reason: reason.trim(),
                  data: { id: selected || upcoming[0].id },
                },
              ]);
              setReason("");
              setSelected("");
              toast.success("Lesson cancelled and replacement scheduled");
            } catch (e) {
              toast.error(tr(e instanceof Error ? e.message : "Could not cancel lesson"));
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3 className="font-semibold">{tr("Cancel and replace a lesson")}</h3>
          <p className="text-sm text-slate-500">
            {tr("Review the next available teaching slot after this subject’s scheduled lessons.")}
          </p>
          <label className="block text-sm">
            {tr("Lesson")}
            <select
              required
              disabled={busy}
              className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3"
              value={selected || upcoming[0].id}
              onChange={(e) => setSelected(e.target.value)}
            >
              {upcoming.map((l) => (
                <option key={l.id} value={l.id}>
                  {new Date(l.startsAt).toLocaleString(intlLocale)} ·{" "}
                  {
                    snapshot.state.courses
                      .find((c) => c.id === courseId)
                      ?.subjects.find((s) => s.id === l.subjectId)?.name
                  }
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            {tr("Reason")}
            <input
              required
              maxLength={1000}
              disabled={busy}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3"
            />
          </label>
          <Button disabled={busy} className="rounded-full bg-[#173c5a]">
            {busy ? tr("Review in progress…") : tr("Review replacement")}
          </Button>
        </form>
      )}
    </div>
  );
}

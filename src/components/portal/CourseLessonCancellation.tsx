import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import type { Command } from "@/lib/course-platform/domain";

export function CourseLessonCancellation({
  snapshot,
  courseId,
  lessonId,
  onReview,
  onClose,
}: {
  snapshot: CoursePortalSnapshot;
  courseId: string;
  lessonId?: string;
  onReview: (commands: Command[]) => Promise<void>;
  onClose?: () => void;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const [reason, setReason] = useState("");
  const [selected, setSelected] = useState(lessonId ?? "");
  const [busy, setBusy] = useState(false);
  const lessons = snapshot.state.sessions
    .filter((lesson) => lesson.courseId === courseId && lesson.status !== "cancelled")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const lesson = lessonId
    ? lessons.find((item) => item.id === lessonId)
    : (lessons.find((item) => item.id === selected) ?? lessons[0]);
  if (
    !lesson ||
    snapshot.state.courses.find((course) => course.id === courseId)?.status !== "active"
  )
    return null;
  return (
    <form
      className="portal-card space-y-4 rounded-[26px] p-5 sm:p-6"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
          await onReview([
            {
              id: crypto.randomUUID(),
              type: "session.cancel_replace",
              courseId,
              reason: reason.trim(),
              data: {
                id: lesson.id,
                ...(Date.parse(lesson.startsAt) <= Date.now() ? { historical: true } : {}),
              },
            },
          ]);
          setReason("");
          setSelected("");
          toast.success(tr("Lesson cancelled and replacement scheduled"));
          onClose?.();
        } catch (error) {
          toast.error(tr(error instanceof Error ? error.message : "Could not cancel lesson"));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3 className="font-semibold">{tr("Cancel and replace a lesson")}</h3>
      <p className="text-sm text-slate-500">
        {tr("Review the next available teaching slot after this subject’s scheduled lessons.")}
      </p>
      {lessonId ? (
        <p className="text-sm">{new Date(lesson.startsAt).toLocaleString(intlLocale)}</p>
      ) : (
        <label className="block text-sm">
          {tr("Lesson")}
          <select
            required
            disabled={busy}
            className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3"
            value={lesson.id}
            onChange={(event) => setSelected(event.target.value)}
          >
            {lessons.map((item) => (
              <option key={item.id} value={item.id}>
                {new Date(item.startsAt).toLocaleString(intlLocale)} ·{" "}
                {
                  snapshot.state.courses
                    .find((course) => course.id === courseId)
                    ?.subjects.find((subject) => subject.id === item.subjectId)?.name
                }
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block text-sm">
        {tr("Reason")}
        <input
          required
          maxLength={1000}
          disabled={busy}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !reason.trim()} className="rounded-full bg-[#173c5a]">
          {busy ? tr("Review in progress…") : tr("Review replacement")}
        </Button>
        {onClose && (
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            {tr("Cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}

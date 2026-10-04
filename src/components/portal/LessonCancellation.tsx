import { usePortalI18n } from "@/i18n/PortalI18n";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  cancelLessonWithMakeup,
  loadCancellableLessons,
  previewLessonCancellation,
  type CancellationPreview,
} from "@/lib/schedule-api";
import { scheduleTime } from "@/lib/schedule";
import type { ClassRecord, TeacherRecord } from "@/lib/portal-data";

export function ReplacementSummary({
  preview,
  cohort,
  teachers,
}: {
  preview: CancellationPreview;
  cohort: ClassRecord;
  teachers: TeacherRecord[];
}) {
  const { tr } = usePortalI18n();

  const assignment = cohort.subjects
    .flatMap((subject) => subject.assignments)
    .find((item) => item.id === preview.replacement.teaching_assignment_id);
  const teacher = teachers.find((item) => item.id === assignment?.teacherId);
  return (
    <div className="space-y-2 rounded-xl bg-sky-50 p-4 text-sm text-sky-900">
      <p className="font-semibold">{tr("One replacement lesson")}</p>
      <p>
        {scheduleTime(preview.replacement.starts_at, preview.replacement.timezone)} ·{" "}
        {preview.replacement.duration_minutes} {tr("min")}
        {teacher ? ` · ${teacher.name}` : ""}
      </p>
      {preview.new_ends_on && (
        <p>
          {tr("Cohort end:")} {preview.old_ends_on} → {preview.new_ends_on}
        </p>
      )}
      <p className="text-xs">
        {tr(
          "Other subjects keep their existing lessons. The cancelled lesson stays in the records, and its payment credit is recalculated.",
        )}
      </p>
    </div>
  );
}

export function LessonCancellation({
  cohort,
  teachers,
  canManage,
  initialLessonId,
  onClose,
  onSaved,
}: {
  cohort: ClassRecord;
  teachers: TeacherRecord[];
  canManage: boolean;
  initialLessonId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { tr } = usePortalI18n();

  const { user } = useAuth();
  const [lessons, setLessons] = useState<Awaited<ReturnType<typeof loadCancellableLessons>>>([]);
  const [lessonId, setLessonId] = useState("");
  const [reason, setReason] = useState("");
  const [review, setReview] = useState<CancellationPreview | null>(null);
  const [requestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    loadCancellableLessons(cohort.id, canManage ? undefined : (user?.id ?? ""))
      .then((data) => {
        if (active) {
          const available = initialLessonId
            ? data.filter((lesson) => lesson.id === initialLessonId)
            : data;
          setLessons(available);
          setLessonId(available[0]?.id ?? "");
        }
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cohort.id, canManage, user?.id, initialLessonId]);
  async function preview(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      setReview(await previewLessonCancellation(lessonId, reason.trim()));
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Could not prepare replacement"));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!review) return;
    setBusy(true);
    setError("");
    try {
      await cancelLessonWithMakeup(lessonId, reason.trim(), requestId, review.token);
      toast.success(
        review.new_ends_on
          ? tr("Lesson replaced; cohort now ends {value0}", { value0: review.new_ends_on })
          : tr("Lesson cancelled and replacement scheduled"),
      );
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Could not cancel lesson"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent closeLabel={tr("Close")} className="rounded-3xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{tr("Cancel and replace a lesson")}</DialogTitle>
          <DialogDescription>
            {tr("Review the next available teaching slot after this subject’s scheduled lessons.")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={preview} className="space-y-4">
          <fieldset disabled={busy || loading || Boolean(review)} className="space-y-4">
            <label className="block space-y-1 text-sm">
              {tr("Lesson")}
              <select
                required
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {!lessons.length && (
                  <option value="">
                    {loading
                      ? tr("Loading lessons…")
                      : tr("No assigned lessons available to cancel")}
                  </option>
                )}
                {lessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>
                    {lesson.title} · {scheduleTime(lesson.starts_at, "Asia/Dubai")}
                    {lesson.makeup_for_lesson_id ? tr(" · Replacement") : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              {tr("Cancellation reason")}
              <Input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={tr("Why does this lesson need to be replaced?")}
              />
            </label>
          </fieldset>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {tr(error)}
            </p>
          )}
          {!review && (
            <Button disabled={busy || loading || !lessonId} type="submit">
              {busy ? tr("Finding replacement…") : tr("Review replacement")}
            </Button>
          )}
        </form>
        {review && (
          <>
            <ReplacementSummary preview={review} cohort={cohort} teachers={teachers} />
            <div className="flex gap-2">
              <Button disabled={busy} onClick={save}>
                {busy ? tr("Saving…") : tr("Cancel lesson and add replacement")}
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => setReview(null)}>
                {tr("Back")}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

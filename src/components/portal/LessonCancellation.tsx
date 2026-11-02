import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import { Button } from "@/components/ui/button";
import { LessonChangeFields, type LessonChangeAction } from "./LessonChangeFields";
import { instantFor, localTime } from "@/lib/course-platform/domain";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  saveLessonChange,
  loadCancellableLessons,
  previewLessonChange,
  type LessonChangePreview,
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
  const [reasonDraft, setReason] = useState<string | null>(null);
  const reason = reasonDraft ?? (user?.role === "teacher" ? tr("Changed by teacher") : "");
  const [action, setAction] = useState<LessonChangeAction>("reschedule");
  const [draft, setDraft] = useState<{ lessonId: string; date: string; time: string } | null>(null);
  const [review, setReview] = useState<LessonChangePreview | null>(null);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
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
          const nextLesson = available.find(
            (lesson) => lesson.status === "scheduled" && Date.parse(lesson.starts_at) > Date.now(),
          );
          setLessonId(nextLesson?.id ?? available[0]?.id ?? "");
        }
      })
      .catch((error: Error) => {
        if (active) setError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cohort.id, canManage, user?.id, initialLessonId]);
  const lesson = lessons.find((item) => item.id === lessonId);
  const slot = lesson?.subject_schedule_slots;
  const timezone =
    (Array.isArray(slot)
      ? slot[0]?.timezone
      : (slot as unknown as { timezone: string } | null)?.timezone) ?? "Asia/Dubai";
  const wall = lesson ? localTime(lesson.starts_at, timezone) : "";
  const fields =
    draft?.lessonId === lessonId
      ? draft
      : { lessonId, date: wall.slice(0, 10), time: wall.slice(11, 16) };
  async function preview(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const newStartsAt =
        action === "reschedule" ? instantFor(`${fields.date}T${fields.time}`, timezone) : null;
      setReview(await previewLessonChange(lessonId, action, reason.trim(), newStartsAt));
      setRequestId(crypto.randomUUID());
    } catch (error) {
      setError(error instanceof Error ? error.message : tr("Could not review changes"));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!review) return;
    setBusy(true);
    setError("");
    try {
      await saveLessonChange(review, reason.trim(), requestId);
      toast.success(
        tr(
          review.action === "cancel"
            ? "Lesson cancelled and replacement scheduled"
            : "Lesson date updated",
        ),
      );
      onSaved();
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : tr("Could not save lesson changes"));
      setReview(null);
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
      <DialogContent
        closeLabel={tr("Close")}
        className="max-h-[85vh] overflow-y-auto rounded-3xl sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>{tr(review ? "Review lesson changes" : "Change a lesson")}</DialogTitle>
          <DialogDescription>{tr("Choose a new date or cancel the lesson.")}</DialogDescription>
        </DialogHeader>
        {!review ? (
          <form onSubmit={preview} className="space-y-5">
            <label className="block space-y-2 text-sm font-medium text-slate-700">
              <span>{tr("Lesson")}</span>
              <select
                required
                disabled={busy || loading}
                value={lessonId}
                onChange={(event) => {
                  setLessonId(event.target.value);
                  setDraft(null);
                }}
                className="h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {!lessons.length && (
                  <option value="">
                    {tr(loading ? "Loading lessons…" : "No assigned lessons available to change")}
                  </option>
                )}
                {lessons.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {scheduleTime(item.starts_at, timezone)}
                  </option>
                ))}
              </select>
            </label>
            <LessonChangeFields
              action={action}
              onActionChange={setAction}
              date={fields.date}
              time={fields.time}
              onDateChange={(date) => setDraft({ ...fields, date })}
              onTimeChange={(time) => setDraft({ ...fields, time })}
              timezone={timezone}
              reason={reason}
              onReasonChange={setReason}
              disabled={busy || loading || !lesson}
            />
            {error && (
              <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                <PortalErrorMessage error={error} fallback="Could not save lesson changes" />
              </div>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onClose}
                className="h-11 rounded-full"
              >
                {tr("Keep lesson")}
              </Button>
              <Button
                disabled={
                  busy ||
                  loading ||
                  !lessonId ||
                  !reason.trim() ||
                  (action === "reschedule" &&
                    (!fields.date ||
                      !fields.time ||
                      `${fields.date}T${fields.time}` === wall.slice(0, 16)))
                }
                type="submit"
                className={`h-11 rounded-full ${action === "cancel" ? "bg-red-700 hover:bg-red-800" : "bg-[#173c5a]"}`}
              >
                {busy
                  ? tr("Review in progress…")
                  : tr(action === "cancel" ? "Review cancellation" : "Review date change")}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2 rounded-2xl bg-sky-50 p-4 text-sm text-slate-700">
              <p className="font-semibold text-slate-900">{lesson?.title}</p>
              <p>
                {tr("Previously:")} {scheduleTime(review.old_starts_at, review.timezone)}
              </p>
              <p className="font-medium">
                {review.new_starts_at
                  ? scheduleTime(review.new_starts_at, review.timezone)
                  : tr("Cancelled")}
              </p>
              <p>
                {review.duration_minutes} {tr("min")} · {review.timezone}
              </p>
            </div>
            {review.replacement && (
              <ReplacementSummary
                preview={review as LessonChangePreview & CancellationPreview}
                cohort={cohort}
                teachers={teachers}
              />
            )}
            <p className="text-sm leading-relaxed text-slate-600">
              {tr(
                review.action === "cancel"
                  ? "The lesson will remain in your history as cancelled. A replacement will be scheduled. Student charges and teacher earnings may change. This preview does not show financial amounts. Check the payment terms before saving."
                  : "Only this lesson moves. Its attendance and history are kept; other lessons keep their dates.",
              )}
            </p>
            <p className="text-sm text-slate-600">
              {tr("Reason")}: {reason.trim()}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setReview(null)}
                className="h-11 rounded-full"
              >
                {tr("Back")}
              </Button>
              <Button
                disabled={busy}
                onClick={save}
                className={`h-11 rounded-full ${review.action === "cancel" ? "bg-red-700 hover:bg-red-800" : "bg-[#173c5a]"}`}
              >
                {busy
                  ? tr("Saving…")
                  : tr(review.action === "cancel" ? "Cancel lesson" : "Save date change")}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import { Button } from "@/components/ui/button";
import { GlassButton, GlassModal } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { LessonChangeFields, type LessonChangeAction } from "./LessonChangeFields";
import { instantFor, localTime } from "@/lib/course-platform/domain";
import { browserTimezone } from "@/lib/course-platform/timezones";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  saveLessonChange,
  loadCancellableLessons,
  previewLessonChange,
  type LessonChangePreview,
  type CancellationPreview,
} from "@/lib/schedule-api";
import { scheduleTime } from "@/lib/schedule";
import type { ClassRecord, TeacherRecord } from "@/lib/portal-data";
import { useStudentGlass } from "./StudentPortalShared";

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
  const glass = useStudentGlass();

  const assignment = cohort.subjects
    .flatMap((subject) => subject.assignments)
    .find((item) => item.id === preview.replacement.teaching_assignment_id);
  const teacher = teachers.find((item) => item.id === assignment?.teacherId);
  return (
    <div
      className={
        glass
          ? "space-y-2 rounded-xl border border-sky-500/25 bg-sky-500/12 p-4 text-sm text-[var(--lg-foreground)]"
          : "space-y-2 rounded-xl bg-sky-50 p-4 text-sm text-sky-900"
      }
    >
      <p className="font-semibold">{tr("One replacement lesson")}</p>
      <p>
        {scheduleTime(preview.replacement.starts_at, browserTimezone())} ·{" "}
        {preview.replacement.duration_minutes} {tr("min")}
        {teacher ? ` · ${teacher.name}` : ""}
      </p>
      <p className="text-xs opacity-75">
        {tr("Cohort timezone:")} {preview.replacement.timezone}
      </p>
      {preview.new_ends_on && (
        <p>
          {tr("Cohort end:")} {preview.old_ends_on} → {preview.new_ends_on}
        </p>
      )}
      <p className="text-xs">{tr("Other subjects keep their existing lessons.")}</p>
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
  const glass = useStudentGlass();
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
  const cohortTimezone =
    (Array.isArray(slot)
      ? slot[0]?.timezone
      : (slot as unknown as { timezone: string } | null)?.timezone) ?? "Asia/Dubai";
  const displayZone = browserTimezone();
  const wall = lesson ? localTime(lesson.starts_at, displayZone) : "";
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
        action === "reschedule" ? instantFor(`${fields.date}T${fields.time}`, displayZone) : null;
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
  const submitDisabled =
    busy ||
    loading ||
    !lessonId ||
    !reason.trim() ||
    (action === "reschedule" &&
      (!fields.date || !fields.time || `${fields.date}T${fields.time}` === wall.slice(0, 16)));

  if (glass) {
    return (
      <GlassModal
        open
        onOpenChange={(open) => {
          if (!open && !busy) onClose();
        }}
        role="dialog"
        size="lg"
        dismissible={!busy}
        className="aura-glass-overlay-modal"
      >
        <GlassModal.Header>
          <GlassModal.Title>
            {tr(review ? "Review lesson changes" : "Change a lesson")}
          </GlassModal.Title>
          <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={busy} />
        </GlassModal.Header>
        <GlassModal.Body className="aura-overlay-body">
          {!review ? (
            <form onSubmit={preview} className="space-y-5">
              <div className="space-y-2">
                <span className="aura-overlay-label">{tr("Lesson")}</span>
                <GlassClassSelect
                  label={tr("Lesson")}
                  disabled={busy || loading}
                  value={lessonId}
                  size="lg"
                  placeholder={tr(
                    loading ? "Loading lessons…" : "No assigned lessons available to change",
                  )}
                  onValueChange={(value) => {
                    setLessonId(value);
                    setDraft(null);
                  }}
                  options={lessons.map((item) => ({
                    value: item.id,
                    label: `${item.title} · ${scheduleTime(item.starts_at, displayZone)}`,
                  }))}
                />
              </div>
              <LessonChangeFields
                action={action}
                onActionChange={setAction}
                date={fields.date}
                time={fields.time}
                onDateChange={(date) => setDraft({ ...fields, date })}
                onTimeChange={(time) => setDraft({ ...fields, time })}
                timezone={displayZone}
                cohortTimezone={cohortTimezone}
                reason={reason}
                onReasonChange={setReason}
                disabled={busy || loading || !lesson}
              />
              {error && (
                <div
                  role="alert"
                  className="aura-overlay-error rounded-xl border border-red-500/25 bg-red-500/12 p-3"
                >
                  <PortalErrorMessage error={error} fallback="Could not save lesson changes" />
                </div>
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <GlassButton
                  type="button"
                  size="lg"
                  disabled={busy}
                  onClick={onClose}
                  className="min-h-11"
                >
                  {tr("Keep lesson")}
                </GlassButton>
                <GlassButton
                  type="submit"
                  variant="filled"
                  destructive={action === "cancel"}
                  size="lg"
                  loading={busy}
                  disabled={submitDisabled}
                  className="min-h-11"
                >
                  {busy
                    ? tr("Preparing review…")
                    : tr(action === "cancel" ? "Review cancellation" : "Review date change")}
                </GlassButton>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2 rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4 text-sm text-[var(--lg-foreground)]">
                <p className="font-semibold">{lesson?.title}</p>
                <p className="text-[var(--lg-muted)]">
                  {tr("Previously:")} {scheduleTime(review.old_starts_at, displayZone)}
                </p>
                <p className="font-medium">
                  {review.new_starts_at
                    ? scheduleTime(review.new_starts_at, displayZone)
                    : tr("Cancelled")}
                </p>
                <p className="text-[var(--lg-muted)]">
                  {review.duration_minutes} {tr("min")} · {displayZone}
                </p>
                <p className="text-xs text-[var(--lg-muted)]">
                  {tr("Cohort timezone:")} {review.timezone}
                </p>
              </div>
              {review.replacement && (
                <ReplacementSummary
                  preview={review as LessonChangePreview & CancellationPreview}
                  cohort={cohort}
                  teachers={teachers}
                />
              )}
              <p className="aura-overlay-description">
                {tr(
                  review.action === "cancel"
                    ? "The cancelled lesson stays in history and a replacement is scheduled. Student charges and teacher earnings may change — check payment terms before saving, as financial amounts aren’t shown here."
                    : "Only this lesson moves. Its attendance and history are kept; other lessons keep their dates.",
                )}
              </p>
              <p className="aura-overlay-muted text-sm">
                {tr("Reason")}: {reason.trim()}
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <GlassButton
                  type="button"
                  size="lg"
                  disabled={busy}
                  onClick={() => setReview(null)}
                  className="min-h-11"
                >
                  {tr("Back")}
                </GlassButton>
                <GlassButton
                  type="button"
                  variant="filled"
                  destructive={review.action === "cancel"}
                  size="lg"
                  loading={busy}
                  disabled={busy}
                  onClick={save}
                  className="min-h-11"
                >
                  {busy
                    ? tr("Saving…")
                    : tr(review.action === "cancel" ? "Cancel lesson" : "Save date change")}
                </GlassButton>
              </div>
            </div>
          )}
        </GlassModal.Body>
      </GlassModal>
    );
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
                    {item.title} · {scheduleTime(item.starts_at, displayZone)}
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
              timezone={displayZone}
              cohortTimezone={cohortTimezone}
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
                  ? tr("Preparing review…")
                  : tr(action === "cancel" ? "Review cancellation" : "Review date change")}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2 rounded-2xl bg-sky-50 p-4 text-sm text-slate-700">
              <p className="font-semibold text-slate-900">{lesson?.title}</p>
              <p>
                {tr("Previously:")} {scheduleTime(review.old_starts_at, displayZone)}
              </p>
              <p className="font-medium">
                {review.new_starts_at
                  ? scheduleTime(review.new_starts_at, displayZone)
                  : tr("Cancelled")}
              </p>
              <p>
                {review.duration_minutes} {tr("min")} · {displayZone}
              </p>
              <p className="text-xs text-slate-500">
                {tr("Cohort timezone:")} {review.timezone}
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
                  ? "The cancelled lesson stays in history and a replacement is scheduled. Student charges and teacher earnings may change — check payment terms before saving, as financial amounts aren’t shown here."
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

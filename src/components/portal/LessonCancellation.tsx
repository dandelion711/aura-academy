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
  const assignment = cohort.subjects
    .flatMap((subject) => subject.assignments)
    .find((item) => item.id === preview.replacement.teaching_assignment_id);
  const teacher = teachers.find((item) => item.id === assignment?.teacherId);
  return (
    <div className="space-y-2 rounded-xl bg-sky-50 p-4 text-sm text-sky-900">
      <p className="font-semibold">One replacement lesson</p>
      <p>
        {scheduleTime(preview.replacement.starts_at, preview.replacement.timezone)} ·{" "}
        {preview.replacement.duration_minutes} min{teacher ? ` · ${teacher.name}` : ""}
      </p>
      <p>
        Cohort end: {preview.old_ends_on} → {preview.new_ends_on}
      </p>
      <p className="text-xs">
        Other subjects keep their existing lessons. The cancelled lesson stays in the records, and
        its payment credit is recalculated.
      </p>
    </div>
  );
}

export function LessonCancellation({
  cohort,
  teachers,
  canManage,
  onClose,
  onSaved,
}: {
  cohort: ClassRecord;
  teachers: TeacherRecord[];
  canManage: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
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
          setLessons(data);
          setLessonId(data[0]?.id ?? "");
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
  }, [cohort.id, canManage, user?.id]);
  async function preview(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      setReview(await previewLessonCancellation(lessonId, reason.trim()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not prepare replacement");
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
      toast.success(`Lesson replaced; cohort now ends ${review.new_ends_on}`);
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not cancel lesson");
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
      <DialogContent className="rounded-3xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Cancel and replace a lesson</DialogTitle>
          <DialogDescription>
            Review the next available lesson for this subject after the cohort end date.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={preview} className="space-y-4">
          <fieldset disabled={busy || loading || Boolean(review)} className="space-y-4">
            <label className="block space-y-1 text-sm">
              Lesson
              <select
                required
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
              >
                {!lessons.length && (
                  <option value="">
                    {loading ? "Loading lessons…" : "No upcoming assigned lessons"}
                  </option>
                )}
                {lessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>
                    {lesson.title} · {scheduleTime(lesson.starts_at, "Asia/Dubai")}
                    {lesson.makeup_for_lesson_id ? " · Replacement" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              Cancellation reason
              <Input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why does this lesson need to be replaced?"
              />
            </label>
          </fieldset>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {!review && (
            <Button disabled={busy || loading || !lessonId} type="submit">
              {busy ? "Finding replacement…" : "Review replacement"}
            </Button>
          )}
        </form>
        {review && (
          <>
            <ReplacementSummary preview={review} cohort={cohort} teachers={teachers} />
            <div className="flex gap-2">
              <Button disabled={busy} onClick={save}>
                {busy ? "Saving…" : "Cancel lesson and add replacement"}
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => setReview(null)}>
                Back
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

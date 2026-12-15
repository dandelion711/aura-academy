import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GlassButton } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import { localTime, type Command } from "@/lib/course-platform/domain";
import { browserTimezone, convertLessonInput } from "@/lib/course-platform/timezones";
import { LessonChangeFields, type LessonChangeAction } from "./LessonChangeFields";
import { useAuth } from "@/context/AuthProvider";
import { useStudentGlass } from "./StudentPortalShared";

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
  const { user } = useAuth();
  const glass = useStudentGlass();
  const [reasonDraft, setReason] = useState<string | null>(null);
  const reason = reasonDraft ?? (user?.role === "teacher" ? tr("Changed by teacher") : "");
  const [selected, setSelected] = useState(lessonId ?? "");
  const [action, setAction] = useState<LessonChangeAction>("reschedule");
  const [draft, setDraft] = useState<{ lessonId: string; date: string; time: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const course = snapshot.state.courses.find((item) => item.id === courseId);
  const lessons = snapshot.state.sessions
    .filter((item) => item.courseId === courseId && item.status !== "cancelled")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const defaultLesson =
    lessons.find((item) => item.status === "planned" && Date.parse(item.startsAt) > Date.now()) ??
    lessons[0];
  const lesson =
    lessons.find((item) => item.id === (lessonId ?? selected)) ??
    (!lessonId ? defaultLesson : undefined);
  if (!lesson || course?.status !== "active") return null;
  const displayZone = browserTimezone();
  const wall = localTime(lesson.startsAt, displayZone);
  const fields =
    draft?.lessonId === lesson.id
      ? draft
      : { lessonId: lesson.id, date: wall.slice(0, 10), time: wall.slice(11, 16) };
  const changed = `${fields.date}T${fields.time}` !== wall.slice(0, 16);
  return (
    <form
      className={onClose && glass ? "space-y-5" : "portal-card space-y-5 rounded-[22px] p-5 sm:p-6"}
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
          const converted =
            action === "reschedule"
              ? convertLessonInput(fields.date, fields.time, displayZone, course.timezone)
              : null;
          await onReview([
            {
              id: crypto.randomUUID(),
              type: action === "cancel" ? "session.cancel_replace" : "session.reschedule",
              courseId,
              reason: reason.trim(),
              data: {
                id: lesson.id,
                ...(converted ? { date: converted.date, time: converted.time } : {}),
                ...(Date.parse(lesson.startsAt) <= Date.now() ? { historical: true } : {}),
              },
            },
          ]);
          setReason(null);
          setDraft(null);
          toast.success(
            tr(
              action === "cancel"
                ? "Lesson cancelled and replacement scheduled"
                : "Lesson date updated",
            ),
          );
          onClose?.();
        } catch (error) {
          setError(error instanceof Error ? error.message : tr("Could not save lesson changes"));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-[#173c5a]">
          <CalendarClock aria-hidden="true" className="h-5 w-5" />
        </span>
        <div>
          <h3 className="font-semibold text-slate-900">{tr("Change a lesson")}</h3>
        </div>
      </div>
      {lessonId ? (
        <div
          className={
            glass
              ? "rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
              : "rounded-2xl border border-slate-200 bg-white/80 p-4"
          }
        >
          <p
            className={`text-sm font-semibold ${glass ? "text-[var(--lg-foreground)]" : "text-slate-900"}`}
          >
            {course.subjects.find((subject) => subject.id === lesson.subjectId)?.name ??
              tr("Lesson")}
          </p>
          <p className={`mt-1 text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}>
            {new Date(lesson.startsAt).toLocaleString(intlLocale, {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: displayZone,
              timeZoneName: "short",
            })}{" "}
            · {lesson.minutes} {tr("min")}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {tr("Cohort timezone:")} {course.timezone}
          </p>
        </div>
      ) : glass ? (
        <div className="space-y-2 text-sm font-medium">
          <span className="block">{tr("Lesson")}</span>
          <GlassClassSelect
            label={tr("Lesson")}
            disabled={busy}
            size="lg"
            value={lesson.id}
            onValueChange={(value) => {
              setSelected(value);
              setDraft(null);
              setError("");
            }}
            options={lessons.map((item) => ({
              value: item.id,
              label: `${new Date(item.startsAt).toLocaleString(intlLocale, { timeZone: displayZone, timeZoneName: "short" })} · ${course.subjects.find((subject) => subject.id === item.subjectId)?.name ?? ""}`,
            }))}
          />
        </div>
      ) : (
        <label className="block space-y-2 text-sm font-medium text-slate-700">
          <span>{tr("Lesson")}</span>
          <select
            required
            disabled={busy}
            className="h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm focus-visible:outline-sky-700"
            value={lesson.id}
            onChange={(event) => {
              setSelected(event.target.value);
              setDraft(null);
              setError("");
            }}
          >
            {lessons.map((item) => (
              <option key={item.id} value={item.id}>
                {new Date(item.startsAt).toLocaleString(intlLocale, {
                  timeZone: displayZone,
                  timeZoneName: "short",
                })}{" "}
                · {course.subjects.find((subject) => subject.id === item.subjectId)?.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <LessonChangeFields
        financialReviewAvailable={user?.role === "admin"}
        action={action}
        onActionChange={(value) => {
          setAction(value);
          setError("");
        }}
        date={fields.date}
        time={fields.time}
        onDateChange={(date) => setDraft({ ...fields, date })}
        onTimeChange={(time) => setDraft({ ...fields, time })}
        timezone={displayZone}
        cohortTimezone={course.timezone}
        reason={reason}
        onReasonChange={setReason}
        disabled={busy}
      />
      {error && (
        <div
          role="alert"
          className={
            glass ? "aura-evaluation-error" : "rounded-xl bg-red-50 p-3 text-sm text-red-700"
          }
        >
          <PortalErrorMessage error={error} fallback="Could not save lesson changes" />
        </div>
      )}
      <div
        className={`flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end ${glass ? "border-[var(--lg-separator)]" : "border-slate-200"}`}
      >
        {onClose &&
          (glass ? (
            <GlassButton
              type="button"
              size="lg"
              disabled={busy}
              onClick={onClose}
              className="min-h-11"
            >
              {tr("Keep lesson")}
            </GlassButton>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
              className="h-11 rounded-full"
            >
              {tr("Keep lesson")}
            </Button>
          ))}
        {glass ? (
          <GlassButton
            type="submit"
            variant="filled"
            destructive={action === "cancel"}
            size="lg"
            loading={busy}
            disabled={
              busy ||
              !reason.trim() ||
              (action === "reschedule" && (!fields.date || !fields.time || !changed))
            }
            className="min-h-11"
          >
            {busy
              ? tr("Preparing review…")
              : tr(action === "cancel" ? "Review cancellation" : "Review date change")}
          </GlassButton>
        ) : (
          <Button
            disabled={
              busy ||
              !reason.trim() ||
              (action === "reschedule" && (!fields.date || !fields.time || !changed))
            }
            className={`h-11 rounded-full ${action === "cancel" ? "bg-red-700 hover:bg-red-800" : "bg-[#173c5a] hover:bg-[#214e70]"}`}
          >
            {busy
              ? tr("Preparing review…")
              : tr(action === "cancel" ? "Review cancellation" : "Review date change")}
          </Button>
        )}
      </div>
    </form>
  );
}

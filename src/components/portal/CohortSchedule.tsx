import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { LessonCancellation, ReplacementSummary } from "./LessonCancellation";
import { useEffect, useId, useState, type FormEvent } from "react";
import { CalendarDays, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassButton, GlassInput, GlassModal } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useStudentGlass } from "./StudentPortalShared";
import {
  WEEKDAYS,
  WEEKDAY_ORDER,
  type ClassRecord,
  type CohortSubject,
  type TeacherRecord,
} from "@/lib/portal-data";
import { canUseSupabase } from "@/lib/supabase";
import {
  loadCohortSchedule,
  loadScheduleLessons,
  previewScheduleChange,
  saveScheduleChange,
} from "@/lib/schedule-api";
import {
  addCalendarDays,
  dateInZone,
  localDateTime,
  localToInstant,
  scheduleTime,
  settingsOn,
  type ScheduleChange,
  type ScheduleLesson,
  type SchedulePreview,
  type ScheduleSeries,
} from "@/lib/schedule";

const field = "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm";

function ScheduleEditor({
  cohort,
  subject,
  series,
  teachers,
  onClose,
  onSaved,
}: {
  cohort: ClassRecord;
  subject: CohortSubject;
  series?: ScheduleSeries;
  teachers: TeacherRecord[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { tr, intlLocale, recurrenceLabel } = usePortalI18n();
  const glass = useStudentGlass();
  const fieldId = useId();

  const [slotId] = useState(() => series?.id ?? crypto.randomUUID());
  const [requestId] = useState(() => crypto.randomUUID());
  const today = dateInZone();
  const initial = series ? settingsOn(series, today) : undefined;
  const [scope, setScope] = useState("from");
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState(today);
  const [time, setTime] = useState(initial?.starts_at.slice(0, 5) ?? "17:00");
  const [day, setDay] = useState(initial?.day_of_week ?? 1);
  const [minutes, setMinutes] = useState(initial?.duration_minutes ?? 60);
  const [zone, setZone] = useState(initial?.timezone ?? "Asia/Dubai");
  const [teacher, setTeacher] = useState(
    initial?.teaching_assignment_id ??
      subject.assignments.find((a) => a.status === "active")?.id ??
      "",
  );
  const [repeat, setRepeat] = useState(initial?.repeat_weeks ?? 1);
  const [paused, setPaused] = useState(false);
  const [historical, setHistorical] = useState(false);
  const [reason, setReason] = useState("");
  const [moveDate, setMoveDate] = useState(today);
  const [lesson, setLesson] = useState<ScheduleLesson | null>(null);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<{ change: ScheduleChange; preview: SchedulePreview } | null>(
    null,
  );

  useEffect(() => {
    if (scope !== "one" || !series || !from) return;
    let active = true;
    setLoadingLesson(true);
    setLesson(null);
    loadScheduleLessons(series.id, from, from)
      .then((lessons) => {
        if (!active) return;
        const found = lessons[0] ?? null;
        setLesson(found);
        if (found) {
          const local = localDateTime(found.starts_at, zone);
          setMoveDate(local.slice(0, 10));
          setTime(local.slice(11));
          setMinutes(found.duration_minutes);
          setTeacher(found.teaching_assignment_id ?? "");
          setPaused(found.status === "cancelled");
        }
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoadingLesson(false);
      });
    return () => {
      active = false;
    };
  }, [scope, series, from, zone]);

  function changeFrom(value: string) {
    setFrom(value);
    if (series && scope !== "one") {
      const settings = settingsOn(series, value);
      setTime(settings.starts_at.slice(0, 5));
      setMinutes(settings.duration_minutes);
      setZone(settings.timezone);
      setTeacher(settings.teaching_assignment_id ?? "");
      setDay(settings.day_of_week);
      setRepeat(settings.repeat_weeks);
    }
  }

  async function preview(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (scope === "range" && until < from)
        throw new Error(tr("The ending date must be on or after the beginning date"));
      if (scope === "one" && !lesson)
        throw new Error(tr("Choose an original lesson date with a generated occurrence"));
      const change: ScheduleChange = {
        kind: !series ? "create" : scope === "one" ? "exception" : "change",
        class_id: cohort.id,
        class_subject_id: subject.id,
        effective_from: from,
        effective_until: scope === "range" ? addCalendarDays(until, 1) : null,
        starts_at: time,
        duration_minutes: minutes,
        timezone: zone,
        teaching_assignment_id: teacher || null,
        day_of_week: day,
        repeat_weeks: repeat,
        paused,
        historical,
        reason: reason.trim(),
        ...(scope === "one" && lesson
          ? {
              lesson_id: lesson.id,
              new_starts_at: paused
                ? lesson.starts_at
                : localToInstant(`${moveDate}T${time}`, zone),
            }
          : {}),
      };
      const result = await previewScheduleChange(slotId, change);
      setReview({ change, preview: result });
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Could not preview schedule"));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!review) return;
    setBusy(true);
    setError("");
    try {
      await saveScheduleChange(slotId, review.change, requestId, review.preview.token);
      toast.success(tr("Schedule updated; lesson records preserved"));
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Could not save schedule"));
    } finally {
      setBusy(false);
    }
  }

  function teacherLabel(assignmentId: string | null) {
    if (!assignmentId) return tr("Unassigned");
    const assignment = subject.assignments.find((item) => item.id === assignmentId);
    return teachers.find((item) => item.id === assignment?.teacherId)?.name ?? tr("Former teacher");
  }

  const reviewSection = review && (
    <section
      className={
        glass
          ? "space-y-3 rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4 text-[var(--lg-foreground)]"
          : "space-y-3 rounded-2xl bg-slate-50 p-4"
      }
    >
      {review.preview.makeup && (
        <ReplacementSummary preview={review.preview.makeup} cohort={cohort} teachers={teachers} />
      )}
      <p className="font-semibold">
        {review.preview.rows.length} {tr("affected lessons")}
      </p>
      <div className="max-h-52 space-y-2 overflow-y-auto">
        {review.preview.rows.map((row) => (
          <p key={row.occurrence_on} className="text-sm">
            <strong className="capitalize">{row.action}</strong> ·{" "}
            {row.old_starts_at && (
              <span
                className={
                  glass ? "block text-xs text-[var(--lg-muted)]" : "block text-xs text-slate-500"
                }
              >
                {tr("Before:")} {scheduleTime(row.old_starts_at, zone, intlLocale)} ·{" "}
                {row.old_duration_minutes} {tr("min ·")}{" "}
                {teacherLabel(row.old_teaching_assignment_id)}
              </span>
            )}
            {row.starts_at && (
              <span className="block text-xs">
                {tr("After:")} {scheduleTime(row.starts_at, zone, intlLocale)} ·{" "}
                {row.duration_minutes} {tr("min ·")} {teacherLabel(row.teaching_assignment_id)}
              </span>
            )}
          </p>
        ))}
        {!review.preview.rows.length && (
          <p className={glass ? "text-sm text-[var(--lg-muted)]" : "text-sm text-slate-500"}>
            {tr("No generated lessons change now. The dated plan is saved for future generation.")}
          </p>
        )}
      </div>
      <p className={glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-600"}>
        {review.preview.attendance_records}{" "}
        {tr(
          "attendance records remain attached. Individual cancellations and moves are preserved during recurring changes.",
        )}
      </p>
      {review.preview.billing.map((bill) => (
        <p
          key={bill.currency}
          className={glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-600"}
        >
          {tr(
            "Current charges: {charges}. Allocated payments: {payments}. Allocations are recalculated on save; this is not a forecast of the new balance.",
            {
              charges:
                bill.current_charges == null
                  ? tr("Price not set")
                  : `${bill.current_charges} ${bill.currency}`,
              payments: `${bill.allocated_payments} ${bill.currency}`,
            },
          )}
        </p>
      ))}
      {!!review.preview.unassigned_lessons && (
        <p className="text-sm text-amber-600">
          {review.preview.unassigned_lessons}{" "}
          {tr("affected lessons have no eligible teacher on that date.")}
        </p>
      )}
      {!!review.preview.conflicts.length && (
        <div
          className={
            glass
              ? "rounded-xl border border-amber-500/30 bg-amber-500/12 p-3 text-sm text-[var(--lg-foreground)]"
              : "rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
          }
        >
          <p className="font-semibold">{tr("Overlapping cohort or teacher lessons")}</p>
          {review.preview.conflicts.map((conflict) => (
            <p key={conflict.lesson_id}>
              {conflict.title} · {scheduleTime(conflict.starts_at, zone, intlLocale)}
            </p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {glass ? (
          <>
            <GlassButton
              type="button"
              variant="filled"
              size="lg"
              loading={busy}
              disabled={busy}
              onClick={save}
              className="min-h-11"
            >
              {busy ? tr("Saving…") : tr("Save reviewed change")}
            </GlassButton>
            <GlassButton
              type="button"
              size="lg"
              disabled={busy}
              onClick={() => setReview(null)}
              className="min-h-11"
            >
              {tr("Edit details")}
            </GlassButton>
          </>
        ) : (
          <>
            <Button disabled={busy} onClick={save} className="rounded-xl bg-[#173c5a]">
              {busy ? tr("Saving…") : tr("Save reviewed change")}
            </Button>
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => setReview(null)}
              className="rounded-xl"
            >
              {tr("Edit details")}
            </Button>
          </>
        )}
      </div>
    </section>
  );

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
        className="aura-glass-overlay-modal aura-evaluation-modal"
      >
        <GlassModal.Header>
          <GlassModal.Title>
            {series ? tr("Change weekly lesson") : tr("Add weekly lesson")} · {subject.name}
          </GlassModal.Title>
          <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={busy} />
        </GlassModal.Header>
        <GlassModal.Body className="aura-overlay-body">
          <p className="aura-overlay-description">
            {tr("Choose when this plan applies, then review the affected lessons.")}
          </p>
          <form onSubmit={preview} className="space-y-4">
            <fieldset disabled={busy || Boolean(review)} className="space-y-4 disabled:opacity-70">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <span className="aura-overlay-label">{tr("Applies to")}</span>
                  <GlassClassSelect
                    label={tr("Applies to")}
                    size="lg"
                    value={scope}
                    onValueChange={setScope}
                    options={[
                      { value: "from", label: tr("From this date onward") },
                      { value: "range", label: tr("For a date range") },
                      ...(series ? [{ value: "one", label: tr("This lesson only") }] : []),
                    ]}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor={`${fieldId}-from`} className="aura-overlay-label">
                    {scope === "one" ? tr("Original lesson date") : tr("Beginning date")}
                  </label>
                  <GlassInput
                    id={`${fieldId}-from`}
                    type="date"
                    required
                    size="lg"
                    value={from}
                    onValueChange={changeFrom}
                    className="aura-overlay-input"
                  />
                </div>
                {scope === "range" && (
                  <div className="space-y-1.5">
                    <label htmlFor={`${fieldId}-until`} className="aura-overlay-label">
                      {tr("Ending date (included)")}
                    </label>
                    <GlassInput
                      id={`${fieldId}-until`}
                      type="date"
                      required
                      min={from}
                      size="lg"
                      value={until}
                      onValueChange={setUntil}
                      className="aura-overlay-input"
                    />
                  </div>
                )}
              </div>
              {scope === "one" && (
                <p className="aura-overlay-hint">
                  {loadingLesson
                    ? tr("Loading lesson…")
                    : lesson
                      ? tr("Selected: {value0} · {value1}", {
                          value0: scheduleTime(lesson.starts_at, zone, intlLocale),
                          value1: tr(lesson.status),
                        })
                      : tr("No generated lesson on that original date. Choose another date.")}
                </p>
              )}
              {series && scope !== "one" && (
                <p className="aura-overlay-hint">
                  {tr(
                    "Original weekday: {weekday}. Changing the weekday keeps each lesson in its original Monday–Sunday week.",
                    { weekday: tr(WEEKDAYS[series.day_of_week]) },
                  )}
                  {scope === "range" && tr(" The previous plan resumes after the ending date.")}
                </p>
              )}
              {series && (
                <label className="flex items-center gap-2 text-sm text-[var(--lg-foreground)]">
                  <input
                    type="checkbox"
                    checked={paused}
                    onChange={(e) => setPaused(e.target.checked)}
                  />
                  {scope === "one"
                    ? tr("Cancel this lesson")
                    : scope === "range"
                      ? tr("Pause lessons during this range")
                      : tr("End lessons from this date")}
                </label>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                {scope === "one" ? (
                  <div className="space-y-1.5">
                    <label htmlFor={`${fieldId}-move-date`} className="aura-overlay-label">
                      {tr("Lesson date")}
                    </label>
                    <GlassInput
                      id={`${fieldId}-move-date`}
                      type="date"
                      required
                      disabled={paused}
                      size="lg"
                      value={moveDate}
                      onValueChange={setMoveDate}
                      className="aura-overlay-input"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <span className="aura-overlay-label">{tr("Weekday")}</span>
                    <GlassClassSelect
                      label={tr("Weekday")}
                      size="lg"
                      value={String(day)}
                      disabled={paused}
                      onValueChange={(value) => setDay(Number(value))}
                      options={WEEKDAY_ORDER.map((d) => ({
                        value: String(d),
                        label: tr(WEEKDAYS[d]),
                      }))}
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <label htmlFor={`${fieldId}-time`} className="aura-overlay-label">
                    {tr("Time")}
                  </label>
                  <GlassInput
                    id={`${fieldId}-time`}
                    type="time"
                    required
                    disabled={paused}
                    size="lg"
                    value={time}
                    onValueChange={setTime}
                    className="aura-overlay-input"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor={`${fieldId}-minutes`} className="aura-overlay-label">
                    {tr("Duration (minutes)")}
                  </label>
                  <GlassInput
                    id={`${fieldId}-minutes`}
                    type="number"
                    min={15}
                    max={480}
                    required
                    disabled={paused}
                    size="lg"
                    value={String(minutes)}
                    onValueChange={(value) => setMinutes(Number(value))}
                    className="aura-overlay-input"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="aura-overlay-label">{tr("Teacher")}</span>
                  <GlassClassSelect
                    label={tr("Teacher")}
                    size="lg"
                    disabled={paused}
                    value={teacher}
                    onValueChange={setTeacher}
                    options={[
                      { value: "", label: tr("Unassigned") },
                      ...subject.assignments.map((a) => ({
                        value: a.id,
                        label: `${teachers.find((t) => t.id === a.teacherId)?.name ?? tr("Teacher")}${a.status !== "active" ? tr(" (ended)") : ""}`,
                      })),
                    ]}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor={`${fieldId}-zone`} className="aura-overlay-label">
                    {tr("Timezone")}
                  </label>
                  <GlassInput
                    id={`${fieldId}-zone`}
                    list="schedule-timezones"
                    value={zone}
                    required
                    size="lg"
                    onValueChange={setZone}
                    placeholder="Asia/Dubai"
                    className="aura-overlay-input"
                  />
                  <datalist id="schedule-timezones">
                    {[
                      "Asia/Dubai",
                      "Europe/London",
                      "Europe/Berlin",
                      "America/New_York",
                      "Asia/Kolkata",
                      "UTC",
                    ].map((z) => (
                      <option key={z} value={z} />
                    ))}
                  </datalist>
                </div>
              </div>
              {scope !== "one" && (
                <div className="space-y-1.5">
                  <span className="aura-overlay-label">{tr("Repeat")}</span>
                  <GlassClassSelect
                    label={tr("Repeat")}
                    size="lg"
                    value={String(repeat)}
                    disabled={paused}
                    onValueChange={(value) => setRepeat(Number(value))}
                    options={Array.from({ length: 8 }, (_, index) => index + 1).map((n) => ({
                      value: String(n),
                      label: recurrenceLabel(n),
                    }))}
                  />
                  <span className="aura-overlay-hint block">
                    {tr("Alternating weeks are anchored to the series beginning date")}
                    {series ? ` (${series.effective_from})` : ""}.
                  </span>
                </div>
              )}
              <div className="space-y-1.5">
                <label htmlFor={`${fieldId}-reason`} className="aura-overlay-label">
                  {tr("Reason")}
                </label>
                <GlassInput
                  id={`${fieldId}-reason`}
                  required
                  size="lg"
                  value={reason}
                  onValueChange={setReason}
                  placeholder={tr("For example: two lessons per week from September")}
                  className="aura-overlay-input"
                />
              </div>
              <label className="flex items-start gap-2 text-sm text-[var(--lg-foreground)]">
                <input
                  className="mt-1"
                  type="checkbox"
                  checked={historical}
                  onChange={(e) => setHistorical(e.target.checked)}
                />
                <span>
                  {tr("Allow a historical correction within these dates.")}
                  <span className="aura-overlay-hint block">
                    {tr(
                      "Past attendance and payment records stay attached. Charges and teacher earnings may change.",
                    )}
                  </span>
                </span>
              </label>
            </fieldset>
            {error && (
              <div
                role="alert"
                className="aura-overlay-error rounded-xl border border-red-500/25 bg-red-500/12 p-3"
              >
                <PortalErrorMessage
                  error={error}
                  fallback="Could not complete this action. Try again."
                />
              </div>
            )}
            {!review && (
              <GlassButton
                type="submit"
                variant="filled"
                size="lg"
                loading={busy}
                disabled={busy || loadingLesson}
                className="min-h-11"
              >
                {busy ? tr("Preparing preview…") : tr("Review changes")}
              </GlassButton>
            )}
          </form>
          {reviewSection}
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
        className="max-h-[90vh] overflow-y-auto rounded-3xl sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle>
            {series ? tr("Change weekly lesson") : tr("Add weekly lesson")} · {subject.name}
          </DialogTitle>
          <DialogDescription>
            {tr("Choose when this plan applies, then review the affected lessons.")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={preview} className="space-y-4">
          <fieldset disabled={busy || Boolean(review)} className="space-y-4 disabled:opacity-70">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-sm">
                {tr("Applies to")}
                <select className={field} value={scope} onChange={(e) => setScope(e.target.value)}>
                  <option value="from">{tr("From this date onward")}</option>
                  <option value="range">{tr("For a date range")}</option>
                  {series && <option value="one">{tr("This lesson only")}</option>}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                {scope === "one" ? tr("Original lesson date") : tr("Beginning date")}
                <Input
                  type="date"
                  required
                  value={from}
                  onChange={(e) => changeFrom(e.target.value)}
                />
              </label>
              {scope === "range" && (
                <label className="space-y-1 text-sm">
                  {tr("Ending date (included)")}
                  <Input
                    type="date"
                    required
                    min={from}
                    value={until}
                    onChange={(e) => setUntil(e.target.value)}
                  />
                </label>
              )}
            </div>
            {scope === "one" && (
              <p className="text-xs text-slate-500">
                {loadingLesson
                  ? tr("Loading lesson…")
                  : lesson
                    ? tr("Selected: {value0} · {value1}", {
                        value0: scheduleTime(lesson.starts_at, zone, intlLocale),
                        value1: tr(lesson.status),
                      })
                    : tr("No generated lesson on that original date. Choose another date.")}
              </p>
            )}
            {series && scope !== "one" && (
              <p className="text-xs text-slate-500">
                {tr(
                  "Original weekday: {weekday}. Changing the weekday keeps each lesson in its original Monday–Sunday week.",
                  { weekday: tr(WEEKDAYS[series.day_of_week]) },
                )}
                {scope === "range" && tr(" The previous plan resumes after the ending date.")}
              </p>
            )}
            {series && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={paused}
                  onChange={(e) => setPaused(e.target.checked)}
                />
                {scope === "one"
                  ? tr("Cancel this lesson")
                  : scope === "range"
                    ? tr("Pause lessons during this range")
                    : tr("End lessons from this date")}
              </label>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              {scope === "one" ? (
                <label className="space-y-1 text-sm">
                  {tr("Lesson date")}
                  <Input
                    type="date"
                    required
                    disabled={paused}
                    value={moveDate}
                    onChange={(e) => setMoveDate(e.target.value)}
                  />
                </label>
              ) : (
                <label className="space-y-1 text-sm">
                  {tr("Weekday")}
                  <select
                    className={field}
                    value={day}
                    disabled={paused}
                    onChange={(e) => setDay(Number(e.target.value))}
                  >
                    {WEEKDAY_ORDER.map((d) => (
                      <option key={d} value={d}>
                        {tr(WEEKDAYS[d])}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="space-y-1 text-sm">
                {tr("Time")}
                <Input
                  type="time"
                  required
                  disabled={paused}
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                {tr("Duration (minutes)")}
                <Input
                  type="number"
                  min={15}
                  max={480}
                  required
                  disabled={paused}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                {tr("Teacher")}
                <select
                  className={field}
                  disabled={paused}
                  value={teacher}
                  onChange={(e) => setTeacher(e.target.value)}
                >
                  <option value="">{tr("Unassigned")}</option>
                  {subject.assignments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {teachers.find((t) => t.id === a.teacherId)?.name ?? tr("Teacher")}
                      {a.status !== "active" ? tr(" (ended)") : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                {tr("Timezone")}
                <Input
                  list="schedule-timezones"
                  value={zone}
                  required
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="Asia/Dubai"
                />
                <datalist id="schedule-timezones">
                  {[
                    "Asia/Dubai",
                    "Europe/London",
                    "Europe/Berlin",
                    "America/New_York",
                    "Asia/Kolkata",
                    "UTC",
                  ].map((z) => (
                    <option key={z} value={z} />
                  ))}
                </datalist>
              </label>
            </div>
            {scope !== "one" && (
              <label className="block space-y-1 text-sm">
                {tr("Repeat")}
                <select
                  className={field}
                  value={repeat}
                  disabled={paused}
                  onChange={(e) => setRepeat(Number(e.target.value))}
                >
                  {Array.from({ length: 8 }, (_, index) => index + 1).map((n) => (
                    <option key={n} value={n}>
                      {recurrenceLabel(n)}
                    </option>
                  ))}
                </select>
                <span className="block text-xs text-slate-500">
                  {tr("Alternating weeks are anchored to the series beginning date")}
                  {series ? ` (${series.effective_from})` : ""}.
                </span>
              </label>
            )}
            <label className="block space-y-1 text-sm">
              {tr("Reason")}
              <Input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={tr("For example: two lessons per week from September")}
              />
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                className="mt-1"
                type="checkbox"
                checked={historical}
                onChange={(e) => setHistorical(e.target.checked)}
              />
              <span>
                {tr("Allow a historical correction within these dates.")}
                <span className="block text-xs text-slate-500">
                  {tr(
                    "Past attendance and payment records stay attached. Charges and teacher earnings may change.",
                  )}
                </span>
              </span>
            </label>
          </fieldset>
          {error && (
            <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              <PortalErrorMessage
                error={error}
                fallback="Could not complete this action. Try again."
              />
            </div>
          )}
          {!review && (
            <Button
              type="submit"
              disabled={busy || loadingLesson}
              className="rounded-xl bg-[#173c5a]"
            >
              {busy ? tr("Preparing preview…") : tr("Review changes")}
            </Button>
          )}
        </form>
        {reviewSection}
      </DialogContent>
    </Dialog>
  );
}

export function CohortSchedule({
  cohort,
  teachers,
  canManage,
  onChanged,
}: {
  cohort: ClassRecord;
  teachers: TeacherRecord[];
  canManage: boolean;
  onChanged: () => void;
}) {
  const { tr, count, recurrenceLabel } = usePortalI18n();
  const glass = useStudentGlass();

  const [cancelling, setCancelling] = useState(false);
  const [series, setSeries] = useState<ScheduleSeries[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<{ subject: CohortSubject; series?: ScheduleSeries } | null>(
    null,
  );
  const [viewDate, setViewDate] = useState(dateInZone());
  const connected = canUseSupabase();
  useEffect(() => {
    if (!connected) {
      setSeries(
        cohort.subjects.flatMap((subject) =>
          subject.scheduleSlots.map((slot) => ({
            id: slot.id,
            class_id: cohort.id,
            class_subject_id: subject.id,
            starts_at: slot.startTime,
            duration_minutes: slot.durationMinutes,
            teaching_assignment_id: slot.teachingAssignmentId ?? null,
            day_of_week: slot.dayOfWeek,
            repeat_weeks: slot.repeatWeeks ?? 1,
            timezone: slot.timezone ?? "Asia/Dubai",
            paused: false,
            effective_from: cohort.startsOn ?? dateInZone(),
            effective_until: cohort.endsOn ? addCalendarDays(cohort.endsOn, 1) : null,
            schedule_changes: [],
          })),
        ),
      );
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    loadCohortSchedule(cohort.id)
      .then((data) => {
        if (active) setSeries(data);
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
  }, [cohort, connected, revision]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{tr("Weekly teaching plan")}</p>
          <p
            className={
              glass ? "mt-1 text-xs text-[var(--lg-muted)]" : "mt-1 text-xs text-slate-500"
            }
          >
            {tr("View the plan on any date, including previous and planned changes.")}
          </p>
        </div>
        <label
          className={
            glass ? "space-y-1 text-xs text-[var(--lg-muted)]" : "space-y-1 text-xs text-slate-500"
          }
        >
          {tr("Plan effective on")}
          {glass ? (
            <GlassInput
              type="date"
              required
              size="md"
              value={viewDate}
              onValueChange={(value) => {
                if (value) setViewDate(value);
              }}
              className="mt-1 min-w-[160px]"
            />
          ) : (
            <Input
              type="date"
              required
              value={viewDate}
              onChange={(e) => {
                if (e.target.value) setViewDate(e.target.value);
              }}
            />
          )}
        </label>
      </div>
      {connected &&
        (glass ? (
          <GlassButton
            type="button"
            size="md"
            className="min-h-11"
            onClick={() => setCancelling(true)}
          >
            {tr("Change a lesson")}
          </GlassButton>
        ) : (
          <Button variant="outline" onClick={() => setCancelling(true)}>
            {tr("Change a lesson")}
          </Button>
        ))}
      {cancelling && (
        <LessonCancellation
          cohort={cohort}
          teachers={teachers}
          canManage={canManage}
          onClose={() => setCancelling(false)}
          onSaved={() => {
            setRevision((v) => v + 1);
            onChanged();
          }}
        />
      )}
      {!connected && (
        <p
          className={
            glass
              ? "rounded-xl border border-sky-500/25 bg-sky-500/12 p-3 text-sm text-[var(--lg-foreground)]"
              : "rounded-xl bg-sky-50 p-3 text-sm text-sky-800"
          }
        >
          {tr(
            "Schedule history and lesson cancellations are available with a connected staff account.",
          )}
        </p>
      )}
      {error && (
        <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          <PortalErrorMessage error={error} fallback="Could not load schedule history:" />
          {glass ? (
            <GlassButton
              type="button"
              size="sm"
              className="mt-2 min-h-11"
              onClick={() => setRevision((v) => v + 1)}
            >
              {tr("Retry")}
            </GlassButton>
          ) : (
            <Button variant="ghost" onClick={() => setRevision((v) => v + 1)}>
              {tr("Retry")}
            </Button>
          )}
        </div>
      )}
      {loading && (
        <p className={glass ? "text-sm text-[var(--lg-muted)]" : "text-sm text-slate-500"}>
          {tr("Loading schedule…")}
        </p>
      )}
      {cohort.subjects.map((subject) => (
        <article
          key={subject.id}
          className={
            glass
              ? "rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
              : "rounded-2xl bg-white/60 p-4"
          }
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold">{subject.name}</p>
            {canManage &&
              (glass ? (
                <GlassButton
                  type="button"
                  size="sm"
                  className="min-h-11 rounded-full"
                  disabled={!connected || loading || Boolean(error)}
                  icon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => setEditor({ subject })}
                >
                  {tr("Add weekly lesson")}
                </GlassButton>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={!connected || loading || Boolean(error)}
                  onClick={() => setEditor({ subject })}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  {tr("Add weekly lesson")}
                </Button>
              ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {series
              .filter((s) => s.class_subject_id === subject.id)
              .map((s) => {
                const settings = settingsOn(s, viewDate);
                const assignment = subject.assignments.find(
                  (a) => a.id === settings.teaching_assignment_id,
                );
                const outsideCohort = Boolean(
                  (cohort.startsOn && viewDate < cohort.startsOn) ||
                  ((cohort.regularEndsOn || cohort.endsOn) &&
                    viewDate > (cohort.regularEndsOn || cohort.endsOn!)),
                );
                return (
                  <div
                    key={s.id}
                    className={
                      glass
                        ? "rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3"
                        : "rounded-xl bg-white p-3"
                    }
                  >
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 shrink-0 text-sky-600" />
                      <div className="flex-1">
                        <p className="text-sm font-medium">
                          {tr(WEEKDAYS[settings.day_of_week])} · {settings.starts_at.slice(0, 5)}{" "}
                          <span
                            className={
                              glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-500"
                            }
                          >
                            {settings.timezone}
                          </span>
                        </p>
                        <p
                          className={
                            glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-500"
                          }
                        >
                          {settings.paused || outsideCohort
                            ? tr("Inactive on this date")
                            : settings.repeat_weeks > 1
                              ? recurrenceLabel(settings.repeat_weeks)
                              : tr("Every week")}{" "}
                          · {settings.duration_minutes} {tr("min")}
                        </p>
                        <p
                          className={
                            glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-500"
                          }
                        >
                          {assignment
                            ? (teachers.find((t) => t.id === assignment.teacherId)?.name ??
                              tr("Teacher"))
                            : tr("Unassigned")}
                        </p>
                      </div>
                      {canManage &&
                        (glass ? (
                          <GlassButton
                            type="button"
                            size="sm"
                            className="min-h-11 min-w-11"
                            aria-label={tr("Change {value0} {value1} lesson", {
                              value0: subject.name,
                              value1: tr(WEEKDAYS[s.day_of_week]),
                            })}
                            icon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => setEditor({ subject, series: s })}
                          />
                        ) : (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={tr("Change {value0} {value1} lesson", {
                              value0: subject.name,
                              value1: tr(WEEKDAYS[s.day_of_week]),
                            })}
                            onClick={() => setEditor({ subject, series: s })}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        ))}
                    </div>
                    <details
                      className={
                        glass
                          ? "mt-3 text-xs text-[var(--lg-muted)]"
                          : "mt-3 text-xs text-slate-500"
                      }
                    >
                      <summary className="cursor-pointer">
                        {tr("Schedule history ·")} {count("changes", s.schedule_changes.length)}
                      </summary>
                      <p className="mt-2">
                        {tr("Initial plan from")} {s.effective_from}
                        {s.effective_until
                          ? tr(" through {value0}", {
                              value0: addCalendarDays(s.effective_until, -1),
                            })
                          : ""}
                        : {tr(WEEKDAYS[s.day_of_week])} {s.starts_at.slice(0, 5)} {s.timezone}
                      </p>
                      {[...s.schedule_changes]
                        .sort((a, b) => b.revision - a.revision)
                        .map((change) => (
                          <p key={change.id} className="mt-2 border-t border-slate-100 pt-2">
                            {change.effective_from}
                            {change.effective_until
                              ? tr(" through {value0}", {
                                  value0: addCalendarDays(change.effective_until, -1),
                                })
                              : tr(" onward")}{" "}
                            ·{" "}
                            {change.settings.kind === "exception"
                              ? tr("Single lesson")
                              : change.settings.paused
                                ? tr("Paused / ended")
                                : `${tr(WEEKDAYS[change.settings.day_of_week])} ${change.settings.starts_at.slice(0, 5)} ${change.settings.timezone}`}
                            <br />
                            {change.reason}
                          </p>
                        ))}
                    </details>
                  </div>
                );
              })}
          </div>
          {!loading && !series.some((s) => s.class_subject_id === subject.id) && (
            <p className="mt-3 text-xs text-slate-500">{tr("No dated weekly lessons yet.")}</p>
          )}
        </article>
      ))}
      {!cohort.subjects.length && (
        <p className="text-sm text-slate-500">{tr("Add a subject before scheduling lessons.")}</p>
      )}
      {editor && (
        <ScheduleEditor
          cohort={cohort}
          subject={editor.subject}
          series={editor.series}
          teachers={teachers}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setRevision((v) => v + 1);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

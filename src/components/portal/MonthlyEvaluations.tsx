import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { portalErrorPresentation } from "@/i18n/portal-messages";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { notificationErrorMessage } from "@/lib/notification-schema";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import { useNotifications } from "@/context/NotificationProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassButton, GlassInput, GlassModal, GlassSpinner } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { loadReportProgress, reconcileReport, type ReportProgress } from "@/lib/notifications";
import { canUseSupabase, supabase } from "@/lib/supabase";
import { latestCompletedSchoolMonth } from "@/lib/billing";
import type { ClassRecord, MonthlyClassworkRecord, StudentRecord } from "@/lib/portal-data";
import { learningFeatures } from "@/lib/course-platform/learning-features";
import { useStudentGlass } from "./StudentPortalShared";

type SaveEvaluation = (
  subject: string,
  student: string,
  month: string,
  score: number,
  note: string,
  submit: boolean,
) => Promise<void>;
function EvaluationRow({
  student,
  record,
  progress,
  onSave,
  glass,
}: {
  student: Pick<StudentRecord, "id" | "name">;
  record?: MonthlyClassworkRecord;
  progress?: ReportProgress;
  onSave: (score: number, note: string, submit: boolean) => Promise<void>;
  glass: boolean;
}) {
  const { tr } = usePortalI18n();

  const [saving, setSaving] = useState(false);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const raw = String(form.get("score") ?? "");
    if (!raw.trim()) return;
    const submit =
      ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ===
      "submit";
    setSaving(true);
    try {
      await onSave(Number(raw), String(form.get("note") ?? ""), submit);
      toast.success(submit ? tr("Evaluation submitted") : tr("Draft saved"));
    } catch (caught) {
      toast.error(tr(caught instanceof Error ? caught.message : tr("Could not save evaluation")));
    } finally {
      setSaving(false);
    }
  };
  const missing = progress?.subjects.filter((subject) => !subject.submitted) ?? [];
  return (
    <form
      onSubmit={save}
      className={
        glass
          ? "space-y-4 rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
          : "space-y-4 rounded-2xl border border-slate-200 bg-white/60 p-4"
      }
    >
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <p className="font-semibold">{student.name}</p>
          <p className="mt-1 text-xs text-slate-500">
            {record?.submittedAt
              ? tr("Submitted")
              : record
                ? tr("Draft — not submitted")
                : tr("Not started")}
            {progress
              ? ` · ${tr("{submitted}/{total} subjects submitted", {
                  submitted: progress.subjects.length - missing.length,
                  total: progress.subjects.length,
                })}`
              : ""}
          </p>
        </div>
        {progress && progress.revision > 0 && (
          <span className="text-xs text-sky-700">
            {tr("Published version {value0}", { value0: progress.revision })}
          </span>
        )}
      </div>
      {missing.length > 0 && (
        <p className="text-xs leading-5 text-amber-800">
          {tr("Waiting for:")}{" "}
          {missing.map((s) => `${s.subject_name} (${s.class_name})`).join(", ")}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-[128px_1fr]">
        <label className="text-xs font-medium">
          {tr("Score (%)")}
          {glass ? (
            <GlassInput
              name="score"
              aria-label={tr("{value0} evaluation score", { value0: student.name })}
              type="number"
              min={0}
              max={100}
              step={0.01}
              required
              size="lg"
              defaultValue={record?.score !== undefined ? String(record.score) : ""}
              className="aura-overlay-input mt-2"
            />
          ) : (
            <Input
              name="score"
              aria-label={tr("{value0} evaluation score", { value0: student.name })}
              type="number"
              min="0"
              max="100"
              step="0.01"
              required
              defaultValue={record?.score ?? ""}
              className="mt-2 bg-white"
            />
          )}
        </label>
        <label className="text-xs font-medium">
          {tr("Teacher feedback")}
          {glass ? (
            <textarea
              name="note"
              aria-label={tr("{value0} teacher feedback", { value0: student.name })}
              defaultValue={record?.note ?? ""}
              maxLength={5000}
              placeholder={tr("Feedback to include in the monthly report")}
              className="aura-overlay-textarea mt-2 min-h-[76px]"
            />
          ) : (
            <Textarea
              name="note"
              aria-label={tr("{value0} teacher feedback", { value0: student.name })}
              defaultValue={record?.note ?? ""}
              maxLength={5000}
              placeholder={tr("Feedback to include in the monthly report")}
              className="mt-2 bg-white"
            />
          )}
        </label>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {glass ? (
          <>
            <GlassButton
              type="submit"
              value="draft"
              variant="glass"
              size="md"
              className="min-h-11"
              disabled={saving}
            >
              {tr("Save draft")}
            </GlassButton>
            <GlassButton
              type="submit"
              value="submit"
              variant="glass"
              size="md"
              className="min-h-11"
              loading={saving}
              disabled={saving}
            >
              {saving
                ? tr("Saving…")
                : progress && progress.revision > 0
                  ? tr("Submit revision")
                  : tr("Submit evaluation")}
            </GlassButton>
          </>
        ) : (
          <>
            <Button type="submit" value="draft" variant="outline" disabled={saving}>
              {tr("Save draft")}
            </Button>
            <Button type="submit" value="submit" disabled={saving} className="bg-[#173c5a]">
              {saving
                ? tr("Saving…")
                : progress && progress.revision > 0
                  ? tr("Submit revision")
                  : tr("Submit evaluation")}
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

export function PerformanceEditor({
  classRecord,
  students,
  records,
  onSave,
}: {
  classRecord: ClassRecord;
  students: StudentRecord[];
  records: MonthlyClassworkRecord[];
  onSave: SaveEvaluation;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const { user, demoMode } = useAuth();
  const demoSubjects = classRecord.subjects.filter(
    (subject) =>
      user?.role === "admin" ||
      subject.assignments.some(
        (assignment) => assignment.teacherId === user?.id && assignment.status === "active",
      ),
  );
  const { dataVersion: refreshVersion } = useNotifications();
  const [month, setMonth] = useState(latestCompletedSchoolMonth);
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= latestCompletedSchoolMonth();
  const [selectedSubjectId, setSubjectId] = useState("");
  const [progress, setProgress] = useState<ReportProgress[]>([]);
  const [loadedMonth, setLoadedMonth] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [limit, setLimit] = useState(10);
  useEffect(() => {
    let cancelled = false;
    if (demoMode || !validMonth) return;
    void loadReportProgress(month)
      .then((data) => {
        if (!cancelled) {
          setProgress(data);
          setLoadedMonth(month);
          setError("");
        }
      })
      .catch((caught) => {
        if (!cancelled) setError(notificationErrorMessage(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [month, validMonth, demoMode, reload, refreshVersion]);
  const cohortProgress =
    loadedMonth === month ? progress.filter((item) => item.class_id === classRecord.id) : [];
  const editableSubjects = demoMode
    ? demoSubjects
    : [
        ...new Map(
          cohortProgress.flatMap((item) =>
            item.subjects
              .filter((subject) => subject.can_edit)
              .map(
                (subject) =>
                  [
                    subject.subject_id,
                    { id: subject.subject_id, name: subject.subject_name },
                  ] as const,
              ),
          ),
        ).values(),
      ];
  const subjectId = editableSubjects.some((subject) => subject.id === selectedSubjectId)
    ? selectedSubjectId
    : (editableSubjects[0]?.id ?? "");
  const eligibleStudents = demoMode
    ? students
    : cohortProgress
        .filter((item) =>
          item.subjects.some((subject) => subject.subject_id === subjectId && subject.can_edit),
        )
        .map((item) => ({ id: item.student_id, name: item.student_name }));
  const loading = !demoMode && validMonth && loadedMonth !== month && !error;
  if (!learningFeatures(classRecord.learningFeatures).classwork)
    return (
      <section className="portal-card rounded-[22px] p-5 sm:p-6">
        <h2 className="font-serif text-2xl">{tr("Monthly evaluations")}</h2>
        <p className="mt-3 text-sm text-slate-500">
          {tr("Classwork scores are disabled for this cohort.")}
        </p>
      </section>
    );
  return (
    <section className="portal-card rounded-[22px] p-5 sm:p-6">
      <h2 className="font-serif text-2xl">{tr("Monthly evaluations")}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        {tr("A cohort report publishes once all required subjects are submitted.")}
      </p>
      <div className="my-5 flex flex-wrap gap-4">
        <label className="text-xs font-medium">
          {tr("Subject")}
          {glass ? (
            <div className="mt-2 min-w-48">
              <GlassClassSelect
                label={tr("Evaluation subject")}
                value={subjectId}
                onValueChange={setSubjectId}
                options={editableSubjects.map((subject) => ({
                  value: subject.id,
                  label: subject.name,
                }))}
              />
            </div>
          ) : (
            <select
              aria-label={tr("Evaluation subject")}
              value={subjectId}
              onChange={(event) => setSubjectId(event.target.value)}
              className="mt-2 block rounded-xl border bg-white p-3 text-sm"
            >
              {editableSubjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          )}
        </label>
        <label className="text-xs font-medium">
          {tr("Month")}
          {glass ? (
            <GlassInput
              aria-label={tr("Evaluation month")}
              type="month"
              value={month}
              max={latestCompletedSchoolMonth()}
              onValueChange={(next) => {
                setMonth(next);
                setError("");
                setLimit(10);
              }}
              size="lg"
              className="aura-overlay-input mt-2 w-48"
            />
          ) : (
            <Input
              aria-label={tr("Evaluation month")}
              type="month"
              value={month}
              max={latestCompletedSchoolMonth()}
              onChange={(event) => {
                setMonth(event.target.value);
                setError("");
                setLimit(10);
              }}
              className="mt-2 bg-white"
            />
          )}
        </label>
      </div>
      {error && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-red-700">
          <PortalErrorMessage error={error} fallback="Could not check evaluation progress." />
          {glass ? (
            <GlassButton
              type="button"
              variant="glass"
              size="sm"
              className="min-h-11"
              onClick={() => setReload((v) => v + 1)}
            >
              {tr("Try again")}
            </GlassButton>
          ) : (
            <Button variant="ghost" onClick={() => setReload((v) => v + 1)}>
              {tr("Try again")}
            </Button>
          )}
        </div>
      )}
      {!validMonth ? (
        <p className="text-sm text-slate-500">{tr("Choose a completed month.")}</p>
      ) : loading ? (
        <p role="status" className="flex items-center gap-2.5 text-sm text-slate-500">
          {glass && <GlassSpinner size="sm" aria-hidden="true" />}
          <span>{tr("Loading…")}</span>
        </p>
      ) : error ? null : !subjectId ? (
        <p className="text-slate-500">
          {tr("No lessons or assigned subjects to evaluate for this month.")}
        </p>
      ) : (
        <div className="space-y-4">
          {eligibleStudents.slice(0, limit).map((student) => {
            const record = records.find(
              (item) =>
                item.studentId === student.id &&
                item.subjectId === subjectId &&
                item.month === month,
            );
            return (
              <EvaluationRow
                key={`${student.id}:${subjectId}:${month}:${record?.score}:${record?.submittedAt}:${record?.note}`}
                student={student}
                record={record}
                progress={cohortProgress.find((item) => item.student_id === student.id)}
                glass={glass}
                onSave={async (score, note, submit) => {
                  await onSave(subjectId, student.id, month, score, note, submit);
                  setReload((v) => v + 1);
                }}
              />
            );
          })}
        </div>
      )}
      {eligibleStudents.length > limit &&
        (glass ? (
          <GlassButton
            type="button"
            variant="glass"
            size="md"
            className="mt-4 min-h-11"
            onClick={() => setLimit((v) => v + 10)}
          >
            {tr("Load more students")}
          </GlassButton>
        ) : (
          <Button variant="outline" className="mt-4" onClick={() => setLimit((v) => v + 10)}>
            {tr("Load more students")}
          </Button>
        ))}
    </section>
  );
}

export function NotificationOperations() {
  const { tr, intlLocale, locale, number } = usePortalI18n();
  const glass = useStudentGlass();

  const { user, demoMode } = useAuth();
  const { dataVersion: refreshVersion } = useNotifications();
  const [month, setMonth] = useState(latestCompletedSchoolMonth);
  const [reports, setReports] = useState<ReportProgress[]>([]);
  const [health, setHealth] = useState<{
    last_run: string | null;
    failed_runs: number;
    missing_billing_dates: number;
    push_pending?: number;
    push_failed_24h?: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<ReportProgress | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (
      demoMode ||
      user?.role !== "admin" ||
      !canUseSupabase() ||
      !supabase ||
      !/^\d{4}-\d{2}$/.test(month)
    )
      return;
    void Promise.all([loadReportProgress(month), supabase.rpc("notification_health")])
      .then(([data, status]) => {
        if (cancelled) return;
        if (status.error) throw status.error;
        setReports(data);
        setHealth(status.data);
        setError("");
      })
      .catch((caught) => {
        if (!cancelled) setError(notificationErrorMessage(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [demoMode, user?.role, month, refreshVersion, reload]);
  if (user?.role !== "admin") return null;
  const stale = !health?.last_run || Date.now() - new Date(health.last_run).getTime() > 90 * 60_000;
  const choices = editing
    ? [
        ...new Map(
          [...editing.subjects, ...editing.current_subjects].map((s) => [s.subject_id, s]),
        ).values(),
      ]
    : [];
  const saveSubjects = async () => {
    if (!editing?.report_id) return;
    setSaving(true);
    try {
      await reconcileReport(editing.report_id, selected, reason);
      setEditing(null);
      setReload((v) => v + 1);
      toast.success(tr("Report subjects saved"));
    } catch (caught) {
      toast.error(
        portalErrorPresentation(
          locale,
          caught instanceof Error ? caught.message : "",
          "Could not save report subjects. Try again.",
        ).message,
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="portal-card mb-5 rounded-[22px] p-5 sm:p-6">
      <h2 className="font-serif text-2xl">{tr("Report delivery status")}</h2>
      {demoMode ? (
        <p className="mt-3 text-sm text-slate-500">
          {tr("Delivery monitoring is available for connected accounts.")}
        </p>
      ) : (
        <>
          {error && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-red-700">
              <PortalErrorMessage
                error={error}
                fallback="Could not load reports and notification status. Try again."
              />
              {glass ? (
                <GlassButton
                  type="button"
                  variant="glass"
                  size="sm"
                  className="min-h-11"
                  onClick={() => setReload((v) => v + 1)}
                >
                  {tr("Try again")}
                </GlassButton>
              ) : (
                <Button variant="ghost" onClick={() => setReload((v) => v + 1)}>
                  {tr("Try again")}
                </Button>
              )}
            </div>
          )}
          {health && (
            <div className="my-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <p
                className={`rounded-xl p-3 text-sm ${
                  glass
                    ? "border border-[var(--lg-separator)] bg-[var(--lg-within)]"
                    : "bg-white/70"
                } ${stale ? (glass ? "text-amber-600 dark:text-amber-300" : "text-amber-800") : glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
              >
                {tr("Reminder scheduler:")} {stale ? tr("Needs attention") : tr("Running")}
                <span className="mt-1 block text-xs">
                  {tr("Last success:")}{" "}
                  {health.last_run
                    ? new Date(health.last_run).toLocaleString(intlLocale)
                    : tr("Not yet run")}
                </span>
              </p>
              <p
                className={`rounded-xl p-3 text-sm ${
                  glass
                    ? "border border-[var(--lg-separator)] bg-[var(--lg-within)]"
                    : "bg-white/70"
                }`}
              >
                {tr("Failed reminder runs (24h): {value0}", {
                  value0: number(health.failed_runs),
                })}
              </p>
              <p
                className={`rounded-xl p-3 text-sm ${
                  glass
                    ? "border border-[var(--lg-separator)] bg-[var(--lg-within)]"
                    : "bg-white/70"
                }`}
              >
                {tr("Active students missing paid-through dates: {value0}", {
                  value0: number(health.missing_billing_dates),
                })}
              </p>
              {typeof health.push_pending === "number" && (
                <p
                  className={`rounded-xl p-3 text-sm ${
                    glass
                      ? "border border-[var(--lg-separator)] bg-[var(--lg-within)]"
                      : "bg-white/70"
                  }`}
                >
                  {tr("Pending push notifications: {value0}", {
                    value0: number(health.push_pending),
                  })}
                </p>
              )}
              {typeof health.push_failed_24h === "number" && (
                <p
                  className={`rounded-xl p-3 text-sm ${
                    glass
                      ? "border border-[var(--lg-separator)] bg-[var(--lg-within)]"
                      : "bg-white/70"
                  } ${health.push_failed_24h > 0 ? (glass ? "text-amber-600 dark:text-amber-300" : "text-amber-800") : ""}`}
                >
                  {tr("Failed push deliveries (24h): {value0}", {
                    value0: number(health.push_failed_24h),
                  })}
                </p>
              )}
            </div>
          )}
          <label className="text-xs font-medium">
            {tr("Report month")}
            {glass ? (
              <GlassInput
                type="month"
                value={month}
                max={latestCompletedSchoolMonth()}
                onValueChange={setMonth}
                size="lg"
                className="aura-overlay-input mt-2 w-48"
              />
            ) : (
              <Input
                type="month"
                value={month}
                max={latestCompletedSchoolMonth()}
                onChange={(e) => setMonth(e.target.value)}
                className="mt-2 w-48 bg-white"
              />
            )}
          </label>
          <div className="mt-4 max-h-96 divide-y divide-slate-100 overflow-auto">
            {reports.map((report) => {
              const missing = report.subjects.filter((s) => !s.submitted);
              const openEdit = () => {
                setEditing(report);
                setSelected(report.subjects.map((s) => s.subject_id));
                setReason("");
              };
              return (
                <div
                  key={`${report.class_id}:${report.student_id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div>
                    <p className="text-sm font-semibold">{report.student_name}</p>
                    <p className="mt-1 text-xs text-sky-700">{report.class_name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {report.subjects.length
                        ? tr("{submitted}/{total} subjects submitted", {
                            submitted: report.subjects.length - missing.length,
                            total: report.subjects.length,
                          })
                        : tr("No required subjects")}{" "}
                      ·{" "}
                      {report.revision
                        ? tr("Published version {value0}", { value0: report.revision })
                        : tr("Not published")}
                    </p>
                    {missing.length > 0 && (
                      <p className="mt-1 text-xs text-amber-800">
                        {tr("Missing:")}{" "}
                        {missing.map((s) => `${s.subject_name} (${s.class_name})`).join(", ")}
                      </p>
                    )}
                  </div>
                  {report.report_id &&
                    (glass ? (
                      <GlassButton
                        type="button"
                        variant="glass"
                        size="md"
                        className="min-h-11"
                        onClick={openEdit}
                      >
                        {tr("Edit required subjects")}
                      </GlassButton>
                    ) : (
                      <Button variant="outline" onClick={openEdit}>
                        {tr("Edit required subjects")}
                      </Button>
                    ))}
                </div>
              );
            })}
          </div>
        </>
      )}
      {glass ? (
        <GlassModal
          open={Boolean(editing)}
          onOpenChange={(open) => {
            if (!open && !saving) setEditing(null);
          }}
          role="dialog"
          size="lg"
          className="aura-glass-overlay-modal"
        >
          <GlassModal.Header>
            <GlassModal.Title>{tr("Required report subjects")}</GlassModal.Title>
            <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={saving} />
          </GlassModal.Header>
          <GlassModal.Body className="aura-overlay-body">
            <p className="aura-overlay-description">
              {tr(
                "Select the required subjects for {student}’s report in {cohort}. If all are submitted, saving publishes the report.",
                { student: editing?.student_name, cohort: editing?.class_name },
              )}
            </p>
            <div className="max-h-64 space-y-3 overflow-auto">
              {choices.map((subject) => (
                <label key={subject.subject_id} className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.includes(subject.subject_id)}
                    onChange={(e) =>
                      setSelected((items) =>
                        e.target.checked
                          ? [...items, subject.subject_id]
                          : items.filter((id) => id !== subject.subject_id),
                      )
                    }
                  />
                  <span>
                    {subject.subject_name} · {subject.class_name}
                  </span>
                </label>
              ))}
            </div>
            {!selected.length && (
              <p className="text-sm text-amber-800">
                {tr(
                  "With no subjects selected, saving publishes a new version that removes scores from this report. Earlier versions stay in history.",
                )}
              </p>
            )}
            <textarea
              aria-label={tr("Reason for changing report subjects")}
              placeholder={tr("Reason for changing required subjects")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className="aura-overlay-textarea"
            />
            <GlassButton
              type="button"
              variant="filled"
              size="lg"
              loading={saving}
              disabled={saving || !reason.trim()}
              className="w-full justify-center"
              onClick={saveSubjects}
            >
              {tr("Save subjects")}
            </GlassButton>
          </GlassModal.Body>
        </GlassModal>
      ) : (
        <Dialog
          open={Boolean(editing)}
          onOpenChange={(open) => {
            if (!open && !saving) setEditing(null);
          }}
        >
          <DialogContent closeLabel={tr("Close")} className="rounded-2xl">
            <DialogHeader>
              <DialogTitle>{tr("Required report subjects")}</DialogTitle>
              <DialogDescription>
                {tr(
                  "Select the required subjects for {student}’s report in {cohort}. If all are submitted, saving publishes the report.",
                  { student: editing?.student_name, cohort: editing?.class_name },
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-64 space-y-3 overflow-auto">
              {choices.map((subject) => (
                <label key={subject.subject_id} className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.includes(subject.subject_id)}
                    onChange={(e) =>
                      setSelected((items) =>
                        e.target.checked
                          ? [...items, subject.subject_id]
                          : items.filter((id) => id !== subject.subject_id),
                      )
                    }
                  />
                  {subject.subject_name} · {subject.class_name}
                </label>
              ))}
            </div>
            {!selected.length && (
              <p className="text-sm text-amber-800">
                {tr(
                  "With no subjects selected, saving publishes a new version that removes scores from this report. Earlier versions stay in history.",
                )}
              </p>
            )}
            <Textarea
              aria-label={tr("Reason for changing report subjects")}
              placeholder={tr("Reason for changing required subjects")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
            <Button disabled={saving || !reason.trim()} onClick={saveSubjects}>
              {tr("Save subjects")}
            </Button>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/context/AuthProvider";
import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { Input } from "@/components/ui/input";
import {
  GlassButton,
  GlassInput,
  GlassModal,
  GlassSegmentedControl,
} from "@/components/ui/portal-glass";
import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { submitTeacherEvaluation } from "@/lib/certificates/api";
import {
  labels,
  evaluationQuestions,
  validEvaluation,
  type TeacherEvaluation,
  type TeacherEvaluationSubmission,
  type Course,
  type ExamComponent,
} from "@/lib/certificates/domain";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { evaluationCsv } from "@/lib/certificates/evaluation-export";

import { ShieldCheck, Download } from "lucide-react";
import { MutationForm } from "./CertificateForms";

function ratingPresets(max: number) {
  return [0, 0.25, 0.5, 0.75, 1].map((fraction) => String(Math.round(max * fraction)));
}

export function TeacherEvaluationForm({
  classId,
  component,
  onDone,
  glass = false,
}: {
  classId: string;
  component: ExamComponent;
  onDone: () => void;
  glass?: boolean;
}) {
  const { tr } = usePortalI18n();
  const id = useId();
  const [scores, setScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(evaluationQuestions.map(({ key }) => [key, ""])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submitForm(form: FormData) {
    const parsedScores = Object.fromEntries(
      evaluationQuestions.map(({ key }) => [key, Number(form.get(key))]),
    );
    const evaluation = {
      class_id: classId,
      component,
      ...parsedScores,
      liked: String(form.get("liked") ?? "").trim(),
      improvements: String(form.get("improvements") ?? "").trim(),
    } as TeacherEvaluationSubmission;
    if (
      !validEvaluation(evaluation) ||
      evaluationQuestions.some(({ key }) => !String(form.get(key) ?? "").trim())
    )
      throw new Error("Enter a whole number within the allowed range for every required question.");
    await submitTeacherEvaluation(evaluation);
  }

  if (glass) {
    async function handleGlassSubmit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      setBusy(true);
      setError("");
      try {
        await submitForm(new FormData(event.currentTarget));
        onDone();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : tr("Unable to save."));
      } finally {
        setBusy(false);
      }
    }

    return (
      <form onSubmit={handleGlassSubmit} className="space-y-4">
        {evaluationQuestions.map(({ key, max, title, description }) => {
          const presets = ratingPresets(max);
          const current = scores[key] ?? "";
          return (
            <div key={key} className="aura-evaluation-question">
              <label htmlFor={`${id}-${key}`} className="aura-evaluation-question-title">
                {tr(title)}
              </label>
              <p id={`${id}-${key}-description`} className="aura-overlay-muted text-sm leading-6">
                {tr(description)}
              </p>
              <p id={`${id}-${key}-range`} className="aura-overlay-hint">
                {tr("Required · Enter a whole number from 0 to {max}", { max })}
              </p>
              <div className="aura-evaluation-controls">
                <GlassSegmentedControl
                  size="md"
                  aria-label={tr(title)}
                  className="aura-evaluation-segmented"
                  value={presets.includes(current) ? current : null}
                  onValueChange={(next) => setScores((previous) => ({ ...previous, [key]: next }))}
                  items={presets.map((value) => ({ value, label: value }))}
                />
                <GlassInput
                  id={`${id}-${key}`}
                  name={key}
                  type="number"
                  inputMode="numeric"
                  required
                  min={0}
                  max={max}
                  step={1}
                  size="lg"
                  value={current}
                  onValueChange={(next) => setScores((previous) => ({ ...previous, [key]: next }))}
                  placeholder={`0–${max}`}
                  trailing={`/ ${max}`}
                  aria-describedby={`${id}-${key}-description ${id}-${key}-range`}
                  className="aura-overlay-input aura-evaluation-number"
                />
              </div>
            </div>
          );
        })}
        <label className="block space-y-2 text-sm font-medium">
          <span className="aura-overlay-label block">
            {tr("What aspects of the course or instruction were most effective? (optional)")}
          </span>
          <textarea name="liked" maxLength={4000} className="aura-overlay-textarea" />
        </label>
        <label className="block space-y-2 text-sm font-medium">
          <span className="aura-overlay-label block">
            {tr("What suggestions do you have for improving the course or instruction? (optional)")}
          </span>
          <textarea name="improvements" maxLength={4000} className="aura-overlay-textarea" />
        </label>
        {error && (
          <div role="alert" className="aura-evaluation-error">
            <PortalErrorMessage error={error} fallback="Unable to save." />
          </div>
        )}
        <GlassButton
          type="submit"
          variant="filled"
          size="lg"
          loading={busy}
          disabled={busy}
          className="w-full justify-center"
        >
          {busy ? tr("Saving…") : tr("Submit evaluation and view results")}
        </GlassButton>
      </form>
    );
  }

  return (
    <MutationForm label="Submit evaluation and view results" onDone={onDone} submit={submitForm}>
      {evaluationQuestions.map(({ key, max, title, description }) => (
        <div key={key} className="space-y-2 rounded-xl border border-slate-200 p-4">
          <label htmlFor={`${id}-${key}`} className="block text-sm font-semibold">
            {tr(title)}
          </label>
          <p id={`${id}-${key}-description`} className="text-sm leading-6 text-slate-600">
            {tr(description)}
          </p>
          <p id={`${id}-${key}-range`} className="text-xs text-slate-500">
            {tr("Required · Enter a whole number from 0 to {max}", { max })}
          </p>
          <Input
            id={`${id}-${key}`}
            name={key}
            type="number"
            inputMode="numeric"
            required
            min={0}
            max={max}
            step={1}
            placeholder={`0–${max}`}
            aria-describedby={`${id}-${key}-description ${id}-${key}-range`}
            className="max-w-40 placeholder:text-slate-400"
          />
        </div>
      ))}
      <label className="block space-y-2 text-sm font-medium">
        <span>
          {tr("What aspects of the course or instruction were most effective? (optional)")}
        </span>
        <textarea
          name="liked"
          maxLength={4000}
          className="min-h-24 w-full rounded-lg border border-slate-200 p-3 font-normal"
        />
      </label>
      <label className="block space-y-2 text-sm font-medium">
        <span>
          {tr("What suggestions do you have for improving the course or instruction? (optional)")}
        </span>
        <textarea
          name="improvements"
          maxLength={4000}
          className="min-h-24 w-full rounded-lg border border-slate-200 p-3 font-normal"
        />
      </label>
    </MutationForm>
  );
}

export function AdminTeacherEvaluations({
  evaluations,
  courses,
}: {
  evaluations: TeacherEvaluation[];
  courses: Course[];
}) {
  const { tr } = usePortalI18n();
  const [courseId, setCourseId] = useState("");
  const responses = evaluations.filter(
    (evaluation) => !courseId || evaluation.class_id === courseId,
  );
  function download() {
    const url = URL.createObjectURL(
      new Blob([evaluationCsv(responses, courses, tr)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `teacher-evaluations-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="space-y-4">
      <div data-motion-enter className="cert-card space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">
              {tr("Teacher evaluations")} · {responses.length}
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              {tr("Anonymous responses · Administrators only")}
            </p>
          </div>
          <GlassButton variant="filled" onClick={download} disabled={!responses.length}>
            <Download size={16} className="mr-2" />
            {tr("Export CSV")}
          </GlassButton>
        </div>
        <div className="max-w-sm">
          <GlassClassSelect
            value={courseId}
            label={tr("Course")}
            onValueChange={setCourseId}
            size="lg"
            options={[
              { value: "", label: tr("All courses") },
              ...courses.map((course) => ({ value: course.id, label: course.name })),
            ]}
          />
        </div>
      </div>
      {!responses.length && (
        <p data-motion-enter className="cert-card text-center text-sm text-slate-500">
          {tr("No evaluations yet")}
        </p>
      )}
      {responses.map((evaluation) => (
        <article data-motion-enter key={evaluation.id} className="cert-card">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-semibold">{evaluation.evaluation_id}</h3>
              <p className="mt-1 text-sm text-slate-500">
                {courses.find((course) => course.id === evaluation.class_id)?.name ??
                  evaluation.class_id}{" "}
                · {tr(labels[evaluation.component])}
              </p>
            </div>
            <time dateTime={evaluation.submitted_on} className="text-sm text-slate-500">
              {evaluation.submitted_on}
            </time>
          </div>
          <dl className="space-y-3 text-sm">
            {evaluationQuestions.map(({ key, title, max }) => (
              <div key={key} className="flex justify-between gap-3">
                <dt>{tr(title)}</dt>
                <dd className="font-medium">
                  {evaluation[key]} / {max}
                </dd>
              </div>
            ))}
            {(["liked", "improvements"] as const).map((key) => (
              <div key={key} className="border-t border-slate-100 pt-3">
                <dt className="font-medium">
                  {tr(
                    key === "liked"
                      ? "What aspects of the course or instruction were most effective? (optional)"
                      : "What suggestions do you have for improving the course or instruction? (optional)",
                  )}
                </dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-slate-600">
                  {evaluation[key] || "—"}
                </dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </section>
  );
}

export type EvaluationTarget = {
  classId: string;
  studentId: string;
  component: ExamComponent;
  courseName?: string;
};
export function TeacherEvaluationDialog({
  evaluation,
  onClose,
  onDone,
}: {
  evaluation: EvaluationTarget | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { user } = useAuth();
  const appearance = usePortalAppearance();
  const portalGlass = Boolean(user) && appearance === "glass";
  const { tr } = usePortalI18n();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const descriptionId = useId();

  useEffect(() => {
    if (!portalGlass || !evaluation) return;
    const frame = requestAnimationFrame(() => {
      titleRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [portalGlass, evaluation]);

  if (portalGlass) {
    return (
      <GlassModal
        open={Boolean(evaluation)}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        role="dialog"
        size="lg"
        className="aura-glass-overlay-modal aura-evaluation-modal"
        aria-describedby={`${descriptionId}-intro ${descriptionId}-privacy`}
      >
        <GlassModal.Header>
          <GlassModal.Title ref={titleRef} tabIndex={-1} className="outline-none">
            {tr("Teacher evaluation")}
          </GlassModal.Title>
          <GlassModal.Close aria-label={tr("Close")} data-side="far" />
        </GlassModal.Header>
        <GlassModal.Body className="aura-overlay-body">
          <p id={`${descriptionId}-intro`} className="aura-overlay-description">
            {evaluation && (
              <>
                {evaluation.courseName} · {tr(labels[evaluation.component])}.{" "}
              </>
            )}
            {tr("Complete the required questions to view your exam results.")}
          </p>
          <div id={`${descriptionId}-privacy`} className="aura-evaluation-privacy">
            <p className="flex items-center gap-2 font-semibold">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>{tr("Your evaluation is anonymous")}</span>
            </p>
            <p className="mt-2 leading-6">
              {tr(
                "Only administrators can view your answers. Your name and student ID are not included in responses or exports. Please avoid adding your name or contact details to the optional answers.",
              )}
            </p>
          </div>
          {evaluation && (
            <TeacherEvaluationForm
              key={`${evaluation.classId}:${evaluation.studentId}:${evaluation.component}`}
              {...evaluation}
              glass
              onDone={onDone}
            />
          )}
        </GlassModal.Body>
      </GlassModal>
    );
  }

  return (
    <Dialog
      open={Boolean(evaluation)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        closeLabel={tr("Close")}
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        aria-describedby={`${descriptionId}-intro ${descriptionId}-privacy`}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus({ preventScroll: true });
        }}
      >
        <DialogHeader>
          <DialogTitle ref={titleRef} tabIndex={-1} className="outline-none">
            {tr("Teacher evaluation")}
          </DialogTitle>
          <DialogDescription id={`${descriptionId}-intro`}>
            {evaluation && (
              <>
                {evaluation.courseName} · {tr(labels[evaluation.component])}.{" "}
              </>
            )}
            {tr("Complete the required questions to view your exam results.")}
          </DialogDescription>
        </DialogHeader>
        <div
          id={`${descriptionId}-privacy`}
          className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950"
        >
          <p className="flex items-center gap-2 font-semibold">
            <ShieldCheck size={18} />
            {tr("Your evaluation is anonymous")}
          </p>
          <p className="mt-2 leading-6">
            {tr(
              "Only administrators can view your answers. Your name and student ID are not included in responses or exports. Please avoid adding your name or contact details to the optional answers.",
            )}
          </p>
        </div>
        {evaluation && (
          <TeacherEvaluationForm
            key={`${evaluation.classId}:${evaluation.studentId}:${evaluation.component}`}
            {...evaluation}
            onDone={onDone}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

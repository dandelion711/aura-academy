import { useId, useState } from "react";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { isInactiveStudent } from "@/lib/student-status";
import { ShowInactiveToggle } from "./ShowInactiveToggle";
import { formatDisplayDate } from "@/lib/date-time";
import { localTime, type Command, type Course, type State } from "@/lib/course-platform/domain";
import { paymentCommand, paymentDefaults, type PaymentInput } from "@/lib/course-platform/payment";
import { setupPrice } from "@/lib/course-platform/cohort-setup";
import type { Review } from "@/lib/course-platform/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GlassButton, GlassInput, GlassModal } from "@/components/ui/portal-glass";
import { CurrencySelect } from "./CurrencySelect";
import { SearchPicker } from "./cohort-admin/SearchPicker";
import { PortalErrorMessage } from "./PortalErrorMessage";
import { useStudentGlass } from "./StudentPortalShared";
import { portalPrimaryAction, portalSecondaryAction } from "./action-styles";

const input =
  "mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600";

export function RecordPaymentDialog({
  state,
  cohort,
  students,
  studentId = "",
  currency,
  onClose,
  onReview,
  onSave,
  onSaved,
}: {
  state: State;
  cohort: Course;
  students: { id: string; name: string; status?: string }[];
  studentId?: string;
  currency?: string;
  onClose: () => void;
  onReview: (commands: Command[]) => Promise<Review>;
  onSave: (commands: Command[], token: string, acknowledged: boolean) => Promise<unknown>;
  onSaved: () => Promise<void>;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const fieldId = useId();
  const today = localTime(new Date().toISOString(), cohort.timezone).slice(0, 10);
  const [requestId] = useState(() => crypto.randomUUID());
  const [values, setValues] = useState<PaymentInput>(() => ({
    studentId,
    ...paymentDefaults(state, cohort.id, today, studentId, currency),
    date: today,
    reference: "",
  }));
  // Opening a payment from an explicitly chosen inactive student keeps that selection visible.
  const [showInactiveStudents, setShowInactiveStudents] = useState(() =>
    isInactiveStudent(students.find((student) => student.id === studentId)?.status),
  );
  const visibleStudents = students.filter(
    (student) => showInactiveStudents || !isInactiveStudent(student.status),
  );
  const [command, setCommand] = useState<Command | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  // After any save attempt, retain the exact receipt and ID until it is confirmed.
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const update = (key: keyof PaymentInput, value: string) => {
    setValues((current) => ({
      ...current,
      ...(key === "studentId"
        ? paymentDefaults(state, cohort.id, today, value, currency)
        : key === "currency"
          ? paymentDefaults(state, cohort.id, today, current.studentId, value)
          : {}),
      [key]: value,
    }));
    setCommand(null);
    setReview(null);
    setError("");
    setAcknowledged(false);
  };
  const prepare = async () => {
    setBusy(true);
    setError("");
    try {
      const next = command ?? paymentCommand(requestId, cohort, values, today);
      setCommand(next);
      setReview(await onReview([next]));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not review changes");
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!command || !review) return;
    setBusy(true);
    setError("");
    try {
      setSaveAttempted(true);
      await onSave([command], review.token, acknowledged);
      setConfirmed(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save changes");
      setReview(null);
      return;
    } finally {
      setBusy(false);
    }
    await finish();
  };
  const finish = async () => {
    setBusy(true);
    setError("");
    try {
      await onSaved();
      onClose();
    } catch {
      setError("Payment recorded, but balances couldn’t refresh. Click Refresh to update.");
    } finally {
      setBusy(false);
    }
  };
  const name =
    students.find((student) => student.id === values.studentId)?.name ?? values.studentId;
  const body = (
    <>
      <p
        className={
          glass ? "aura-overlay-description font-medium" : "text-sm font-medium text-slate-800"
        }
      >
        {cohort.name}
      </p>
      {error && (
        <div
          role="alert"
          className={
            glass ? "aura-evaluation-error" : "rounded-xl bg-red-50 p-3 text-sm text-red-800"
          }
        >
          <PortalErrorMessage error={error} fallback="Could not record the payment. Try again." />
        </div>
      )}
      <fieldset disabled={busy} className="space-y-4">
        {confirmed ? (
          <>
            <p role="status">{tr("Payment recorded")}</p>
            {glass ? (
              <GlassButton
                type="button"
                variant="filled"
                className="min-h-11"
                disabled={busy}
                onClick={() => void finish()}
              >
                {tr("Refresh")}
              </GlassButton>
            ) : (
              <button className={portalPrimaryAction} onClick={() => void finish()}>
                {tr("Refresh")}
              </button>
            )}
          </>
        ) : review && command ? (
          <div className="space-y-4">
            <h3 className="font-semibold">{tr("Review payment")}</h3>
            <p className="text-sm">
              {name} · {setupPrice(command.data.amount, command.data.currency)} ·{" "}
              {formatDisplayDate(values.date, intlLocale)}
            </p>
            <p className={`text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}>
              {command.data.reference}
            </p>
            {review.issues.length > 0 && (
              <label
                className={
                  glass
                    ? "block rounded-xl border border-amber-500/25 bg-amber-500/12 p-3 text-sm text-[var(--lg-foreground)]"
                    : "block rounded-xl bg-amber-50 p-3 text-sm"
                }
              >
                <ul className="mb-3 list-disc pl-5">
                  {review.issues.map((issue) => (
                    <li key={issue}>{tr(issue)}</li>
                  ))}
                </ul>
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                />{" "}
                {tr("I have reviewed these warnings.")}
              </label>
            )}
            <div className="flex flex-wrap gap-3">
              {glass ? (
                <GlassButton
                  type="button"
                  variant="filled"
                  className="min-h-11"
                  loading={busy}
                  disabled={busy || (review.issues.length > 0 && !acknowledged)}
                  onClick={() => void save()}
                >
                  {busy ? tr("Saving…") : tr("Record payment")}
                </GlassButton>
              ) : (
                <button
                  className={portalPrimaryAction}
                  disabled={busy || (review.issues.length > 0 && !acknowledged)}
                  onClick={() => void save()}
                >
                  {busy ? tr("Saving…") : tr("Record payment")}
                </button>
              )}
              {!saveAttempted &&
                (glass ? (
                  <GlassButton type="button" className="min-h-11" onClick={() => setReview(null)}>
                    {tr("Back")}
                  </GlassButton>
                ) : (
                  <button className={portalSecondaryAction} onClick={() => setReview(null)}>
                    {tr("Back")}
                  </button>
                ))}
            </div>
          </div>
        ) : (
          <form
            id={`${fieldId}-form`}
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void prepare();
            }}
          >
            <fieldset disabled={saveAttempted} className="space-y-4">
              <div>
                <label className="block text-sm font-medium">{tr("Student")}</label>
                <SearchPicker
                  label={tr("Student")}
                  choices={visibleStudents}
                  value={values.studentId}
                  onChange={(value) => update("studentId", String(value))}
                />
              </div>
              <ShowInactiveToggle
                records="students"
                checked={showInactiveStudents}
                onChange={(checked) => {
                  setShowInactiveStudents(checked);
                  if (
                    !checked &&
                    isInactiveStudent(
                      students.find((student) => student.id === values.studentId)?.status,
                    )
                  )
                    update("studentId", "");
                }}
              />
              <label className="block text-sm font-medium">
                {tr("Amount")}
                {glass ? (
                  <GlassInput
                    size="lg"
                    className="mt-2"
                    inputMode="decimal"
                    required
                    value={values.amount}
                    onValueChange={(value) => update("amount", value)}
                  />
                ) : (
                  <input
                    className={input}
                    inputMode="decimal"
                    required
                    value={values.amount}
                    onChange={(event) => update("amount", event.target.value)}
                  />
                )}
              </label>
              <div>
                <label htmlFor={`${fieldId}-currency`} className="block text-sm font-medium">
                  {tr("Currency")}
                </label>
                <CurrencySelect
                  id={`${fieldId}-currency`}
                  label="Currency"
                  value={values.currency}
                  onChange={(value) => update("currency", value)}
                  className={input}
                />
              </div>
              <label className="block text-sm font-medium">
                {tr("Payment date")}
                {glass ? (
                  <GlassInput
                    size="lg"
                    className="mt-2"
                    type="date"
                    max={today}
                    required
                    value={values.date}
                    onValueChange={(value) => update("date", value)}
                  />
                ) : (
                  <input
                    className={input}
                    type="date"
                    max={today}
                    required
                    value={values.date}
                    onChange={(event) => update("date", event.target.value)}
                  />
                )}
              </label>
              <label className="block text-sm font-medium">
                {tr("Payment reference or note")}
                {glass ? (
                  <GlassInput
                    size="lg"
                    className="mt-2"
                    required
                    value={values.reference}
                    onValueChange={(value) => update("reference", value)}
                  />
                ) : (
                  <input
                    className={input}
                    required
                    value={values.reference}
                    onChange={(event) => update("reference", event.target.value)}
                  />
                )}
              </label>
            </fieldset>
            {glass ? (
              <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--lg-separator)] pt-4">
                <GlassButton type="button" className="min-h-11" disabled={busy} onClick={onClose}>
                  {tr(confirmed ? "Close" : "Cancel")}
                </GlassButton>
                <GlassButton
                  type="submit"
                  variant="filled"
                  className="min-h-11"
                  loading={busy}
                  disabled={busy}
                >
                  {busy ? tr("Reviewing…") : tr("Review payment")}
                </GlassButton>
              </div>
            ) : (
              <button className={portalPrimaryAction} disabled={busy}>
                {busy ? tr("Reviewing…") : tr("Review payment")}
              </button>
            )}
          </form>
        )}
        {glass ? (
          confirmed || (review && command) ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--lg-separator)] pt-4">
              <GlassButton type="button" className="min-h-11" disabled={busy} onClick={onClose}>
                {tr(confirmed ? "Close" : "Cancel")}
              </GlassButton>
            </div>
          ) : null
        ) : (
          <button type="button" className={portalSecondaryAction} onClick={onClose}>
            {tr(confirmed ? "Close" : "Cancel")}
          </button>
        )}
      </fieldset>
    </>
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
          <GlassModal.Title>{tr("Record payment")}</GlassModal.Title>
          <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={busy} />
        </GlassModal.Header>
        <GlassModal.Body className="aura-overlay-body">{body}</GlassModal.Body>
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
        className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
        closeLabel={tr("Close")}
      >
        <DialogHeader>
          <DialogTitle>{tr("Record payment")}</DialogTitle>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

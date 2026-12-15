import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { toast } from "sonner";
import { coverageSummary, schoolDate, type LessonCoverage } from "@/lib/billing";
import { latestPaymentDefaults } from "@/lib/course-platform/payment";
import { browserTimezone } from "@/lib/course-platform/timezones";
import { formatDisplayDate } from "@/lib/date-time";
import { scheduleTime } from "@/lib/schedule";
import { canUseSupabase } from "@/lib/supabase";
import {
  assignPaymentToCohort,
  loadStudentBillingDetails,
  recordStudentPayment,
  type StudentBillingDetails as BillingDetails,
  type StudentPayment,
} from "@/lib/portal-api";
import { formatManualPrice, formatPriceTotals, type StudentBilling } from "@/lib/portal-workflows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GlassButton, GlassInput, GlassModal, GlassSpinner } from "@/components/ui/portal-glass";
import { useStudentGlass } from "./StudentPortalShared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

function billingDate(intlLocale: string, value: string) {
  if (!value) return "Not covered yet";
  return formatDisplayDate(value, intlLocale);
}

const coverageStatusLabel: Partial<Record<LessonCoverage["status"], string>> = {
  opening_coverage: "Previously covered",
  paid: "Paid",
  partial: "Partial",
  unpaid: "Unpaid",
};

export function LessonCoverageList({ lessons }: { lessons: LessonCoverage[] }) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const [displayZone, setDisplayZone] = useState("UTC");
  useEffect(() => {
    setDisplayZone(browserTimezone());
  }, []);

  const [limit, setLimit] = useState(12);
  if (!lessons.length)
    return (
      <p className={`py-4 text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}>
        {tr(
          "No enrolled lessons scheduled yet. Payments remain as credit until lessons are added.",
        )}
      </p>
    );
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] text-left text-sm">
          <thead>
            <tr
              className={
                glass
                  ? "border-b border-[var(--lg-separator)] text-[var(--lg-muted)]"
                  : "border-b text-slate-500"
              }
            >
              <th className="py-3">{tr("Lesson ({value0})", { value0: displayZone })}</th>
              <th>{tr("Price")}</th>
              <th>{tr("Applied")}</th>
              <th>{tr("Coverage")}</th>
            </tr>
          </thead>
          <tbody>
            {lessons.slice(0, limit).map((lesson) => (
              <tr
                key={lesson.lessonId}
                className={
                  glass ? "border-b border-[var(--lg-separator)]" : "border-b border-slate-100"
                }
              >
                <td className="py-3 pr-3">
                  <p className="font-medium">
                    {scheduleTime(lesson.startsAt, displayZone, intlLocale)}
                  </p>
                  <p className={`mt-1 ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}>
                    {lesson.className} · {lesson.title}
                  </p>
                </td>
                <td className="pr-3">
                  {lesson.lessonPrice === null
                    ? tr("Not set")
                    : formatManualPrice(
                        { amount: lesson.lessonPrice, currency: lesson.currency },
                        intlLocale,
                      )}
                </td>
                <td className="pr-3">
                  {lesson.status === "opening_coverage"
                    ? tr("Previously covered")
                    : formatManualPrice(
                        { amount: lesson.amountPaid, currency: lesson.currency },
                        intlLocale,
                      )}
                </td>
                <td>
                  <span
                    className={`inline-block rounded-lg px-2 py-1 ${lesson.status === "paid" || lesson.status === "opening_coverage" ? "bg-emerald-50 text-emerald-700" : lesson.status === "partial" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}
                  >
                    {tr(coverageStatusLabel[lesson.status] ?? lesson.status)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit < lessons.length &&
        (glass ? (
          <GlassButton
            type="button"
            size="md"
            className="mt-4 min-h-11"
            onClick={() => setLimit((value) => value + 24)}
          >
            {tr("Show more lessons ({count} left)", { count: lessons.length - limit })}
          </GlassButton>
        ) : (
          <Button
            variant="outline"
            className="mt-4 rounded-xl"
            onClick={() => setLimit((value) => value + 24)}
          >
            {tr("Show more lessons ({count} left)", { count: lessons.length - limit })}
          </Button>
        ))}
    </div>
  );
}

export function BillingTotals({ details }: { details: BillingDetails }) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const currencyLabels = new Map<string, string>();
  [
    details.billing.currency,
    ...details.payments.map((payment) => payment.currency),
    ...details.lessons.map((lesson) => lesson.currency),
  ].forEach((currency) => currencyLabels.set(currency.trim().toLowerCase(), currency.trim()));
  const summaries = [...currencyLabels].map(([key, currency]) => ({
    currency,
    summary: coverageSummary(
      details.lessons.filter((lesson) => lesson.currency.trim().toLowerCase() === key),
      details.payments.filter((payment) => payment.currency.trim().toLowerCase() === key),
    ),
  }));
  const totalLabel = (field: "totalPaid" | "credit" | "outstanding") => {
    const prices = summaries
      .map(({ currency, summary }) => ({ currency, amount: summary[field] }))
      .filter(({ amount }) => amount !== 0);
    return formatPriceTotals(
      prices.length ? prices : [{ amount: 0, currency: details.billing.currency }],
    );
  };
  const unusedCredit = summaries.filter(
    ({ currency, summary }) =>
      summary.credit > 0 &&
      !details.lessons.some(
        (lesson) =>
          lesson.currency.trim().toLowerCase() === currency.trim().toLowerCase() &&
          (lesson.status === "unpaid" || lesson.status === "partial"),
      ),
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [tr("Payments received"), totalLabel("totalPaid")],
          [tr("Remaining credit"), totalLabel("credit")],
          [tr("Due for started lessons"), totalLabel("outstanding")],
        ].map(([label, value]) => (
          <div
            key={label}
            className={
              glass
                ? "rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3"
                : "rounded-xl bg-slate-50 p-3"
            }
          >
            <p className={`text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}>
              {tr(label)}
            </p>
            <p className="mt-2 font-semibold">{value}</p>
          </div>
        ))}
        <div
          className={
            glass
              ? "rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3"
              : "rounded-xl bg-slate-50 p-3"
          }
        >
          <p className={`text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}>
            {tr("Covered lessons")}
          </p>
          <p className="mt-2 font-semibold">
            {summaries.reduce((total, item) => total + item.summary.coveredLessons, 0)}
          </p>
        </div>
      </div>
      {unusedCredit.map(({ currency, summary }) => (
        <p
          key={currency}
          className={
            glass
              ? "rounded-2xl border border-amber-500/25 bg-amber-500/12 p-3 text-sm text-[var(--lg-foreground)]"
              : "rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
          }
        >
          {tr("{amount} credit remaining. It will automatically cover future {currency} lessons.", {
            amount: formatManualPrice({ amount: summary.credit, currency }, intlLocale),
            currency,
          })}
        </p>
      ))}
    </div>
  );
}

function defaultPaymentAmount(data: BillingDetails) {
  return latestPaymentDefaults(
    [...data.payments]
      .reverse()
      .filter((payment) => payment.classId === data.billing.classId)
      .map((payment) => ({ ...payment, date: payment.paidAt })),
    data.billing.currency,
    data.billing.currency,
  ).amount;
}

export function StudentBillingDetailsDialog({
  name,
  billing,
  onRefresh,
}: {
  name: string;
  billing: StudentBilling;
  onRefresh: (billing: StudentBilling) => void;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState<BillingDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [amount, setAmount] = useState("");
  const amountEdited = useRef(false);
  const [paidOn, setPaidOn] = useState(() => schoolDate());
  const [description, setDescription] = useState("");
  // Reuse the exact receipt ID after an uncertain network response, preventing duplicate credit.
  const pendingPayment = useRef<StudentPayment | null>(null);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const billingRef = useRef(billing);
  billingRef.current = billing;

  useEffect(() => {
    if (!open) return;
    if (!canUseSupabase()) {
      setDetails((previous) => ({
        billing: billingRef.current,
        payments: previous?.payments ?? [],
        lessons: [],
      }));
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    loadStudentBillingDetails(billing.studentId, billing.classId)
      .then((data) => {
        if (!active) return;
        setDetails(data);
        if (!amountEdited.current && !pendingPayment.current) setAmount(defaultPaymentAmount(data));
        refreshRef.current(data.billing);
      })
      .catch((reason) => {
        if (active) setError(reason.message || "Could not load billing details");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, billing.studentId, billing.classId, revision]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !details) return;
    const value = Number(amount);
    if (
      !pendingPayment.current &&
      (!Number.isFinite(value) || value <= 0 || !/^\d+(\.\d{1,2})?$/.test(amount))
    ) {
      toast.error(tr("Enter an amount greater than 0 (up to 2 decimal places)."));
      return;
    }
    if (!paidOn || paidOn > schoolDate()) {
      toast.error(tr("Choose today or an earlier payment date"));
      return;
    }
    setSaving(true);
    setError("");
    const payment = pendingPayment.current ?? {
      id: crypto.randomUUID(),
      classId: billing.classId,
      amount: value,
      currency: details.billing.currency,
      description: description.trim() || tr("Tuition payment"),
      paidAt: `${paidOn}T00:00:00+04:00`,
    };
    pendingPayment.current = payment;
    try {
      await recordStudentPayment(billing.studentId, payment);
    } catch (reason) {
      // A retry submits the same receipt even if the server saved it before the connection failed.
      if (typeof (reason as { code?: string }).code === "string") {
        pendingPayment.current = null;
        setError((reason as Error).message || tr("Could not record payment"));
      } else {
        setError(
          tr("{value0}. Retry to confirm this same payment.", {
            value0: (reason as Error).message || "Could not record payment",
          }),
        );
      }
      setSaving(false);
      return;
    }
    pendingPayment.current = null;
    amountEdited.current = false;
    setAmount(String(payment.amount));
    setDescription("");
    toast.success(tr("Payment recorded"));
    try {
      const next = canUseSupabase()
        ? await loadStudentBillingDetails(billing.studentId, billing.classId)
        : { ...details, payments: [payment, ...details.payments] };
      setDetails(next);
      onRefresh(next.billing);
    } catch {
      setError(tr("Payment was saved. Reload billing to see the updated coverage."));
    } finally {
      setSaving(false);
    }
  };

  const handleOpenChange = (value: boolean) => {
    if (!saving) {
      if (value) {
        amountEdited.current = false;
        if (!pendingPayment.current) setAmount(details ? defaultPaymentAmount(details) : "");
      }
      setOpen(value);
    }
  };

  const modalBody = (
    <>
      {loading &&
        (glass ? (
          <div role="status" className="aura-overlay-loading py-6">
            <GlassSpinner size="sm" aria-hidden="true" />
            <span>{tr("Loading billing…")}</span>
          </div>
        ) : (
          <p className="py-6 text-sm" role="status">
            {tr("Loading billing…")}
          </p>
        ))}
      {error && (
        <div
          role="alert"
          className={
            glass
              ? "aura-overlay-error rounded-xl border border-red-500/25 bg-red-500/12 p-3"
              : "rounded-xl bg-red-50 p-3 text-sm text-red-700"
          }
        >
          {pendingPayment.current ? (
            <>
              <p>
                {tr(
                  "Could not confirm whether this payment was recorded. Retry the same payment to check.",
                )}
              </p>
              <details className="mt-2 break-words text-xs">
                <summary>{tr("Technical details")}</summary>
                {error}
              </details>
            </>
          ) : (
            <PortalErrorMessage error={error} fallback="Could not load billing details" />
          )}
          {glass ? (
            <GlassButton
              type="button"
              size="sm"
              className="mt-2 min-h-11"
              disabled={saving}
              onClick={() => setRevision((value) => value + 1)}
            >
              {tr("Reload billing")}
            </GlassButton>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="ml-3"
              disabled={saving}
              onClick={() => setRevision((value) => value + 1)}
            >
              {tr("Reload billing")}
            </Button>
          )}
        </div>
      )}
      {details && !loading && (
        <div className="space-y-6">
          <div
            className={
              glass
                ? "portal-next-lesson rounded-2xl p-4 text-white"
                : "rounded-2xl bg-[#173c5a] p-4 text-white"
            }
          >
            <p className="text-sm text-sky-100">{tr("Paid through · calculated automatically")}</p>
            <p className="mt-1 text-2xl">
              {tr(billingDate(intlLocale, details.billing.paidThrough))}
            </p>
            {details.billing.openingPaidThrough && (
              <p className="mt-2 text-sm text-sky-100">
                {tr(
                  "Lessons through {date} were already covered before your current balance started.",
                  {
                    date: tr(billingDate(intlLocale, details.billing.openingPaidThrough)),
                  },
                )}
              </p>
            )}
          </div>
          <BillingTotals details={details} />
          {!!details.unassignedPayments?.length && (
            <div
              className={
                glass
                  ? "rounded-2xl border border-amber-500/25 bg-amber-500/12 p-4 text-sm text-[var(--lg-foreground)]"
                  : "rounded-xl bg-amber-50 p-4 text-sm"
              }
            >
              <p className="font-semibold">{tr("Payments awaiting a cohort")}</p>
              <p>
                {tr(
                  "These payments aren’t linked to a cohort yet. Assigning one applies it only to {cohort}.",
                  {
                    cohort: billing.className ?? tr("this cohort"),
                  },
                )}
              </p>
              {details.unassignedPayments.map((payment) => (
                <div
                  key={payment.id}
                  className="mt-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    {tr(billingDate(intlLocale, payment.paidAt))} ·{" "}
                    {formatManualPrice(payment, intlLocale)} · {payment.description}
                  </span>
                  {glass ? (
                    <GlassButton
                      type="button"
                      size="sm"
                      className="min-h-11"
                      disabled={
                        saving ||
                        payment.currency.trim().toLowerCase() !==
                          details.billing.currency.trim().toLowerCase()
                      }
                      onClick={async () => {
                        if (!billing.classId) return;
                        setSaving(true);
                        try {
                          await assignPaymentToCohort(payment.id, billing.classId);
                          setRevision((value) => value + 1);
                        } catch (error) {
                          setError(
                            error instanceof Error ? error.message : "Could not assign payment",
                          );
                        } finally {
                          setSaving(false);
                        }
                      }}
                    >
                      {tr("Assign to this cohort")}
                    </GlassButton>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        saving ||
                        payment.currency.trim().toLowerCase() !==
                          details.billing.currency.trim().toLowerCase()
                      }
                      onClick={async () => {
                        if (!billing.classId) return;
                        setSaving(true);
                        try {
                          await assignPaymentToCohort(payment.id, billing.classId);
                          setRevision((value) => value + 1);
                        } catch (error) {
                          setError(
                            error instanceof Error ? error.message : "Could not assign payment",
                          );
                        } finally {
                          setSaving(false);
                        }
                      }}
                    >
                      {tr("Assign to this cohort")}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
          <form
            onSubmit={submit}
            className={
              glass
                ? "space-y-3 rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
                : "space-y-3 rounded-2xl border border-slate-200 p-4"
            }
          >
            <h3 className="font-semibold">{tr("Add payment")}</h3>
            {details.billing.defaultLessonPrice <= 0 && (
              <p
                className={`text-sm ${glass ? "text-amber-600 dark:text-amber-300" : "text-amber-700"}`}
              >
                {tr("Set the lesson price before recording a payment.")}
              </p>
            )}
            {!canUseSupabase() && (
              <p className={`text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}>
                {tr("Preview payments are kept for this session.")}
              </p>
            )}
            <fieldset
              disabled={
                saving || details.billing.defaultLessonPrice <= 0 || !!pendingPayment.current
              }
              className="grid gap-3 sm:grid-cols-3"
            >
              <div className="space-y-2">
                <Label htmlFor="payment-amount">
                  {tr("Amount ({currency})", { currency: details.billing.currency })}
                </Label>
                {glass ? (
                  <GlassInput
                    id="payment-amount"
                    type="number"
                    size="lg"
                    min="0.01"
                    max="99999999.99"
                    step="0.01"
                    required
                    value={amount}
                    className="aura-overlay-input"
                    onValueChange={(nextValue) => {
                      amountEdited.current = true;
                      setAmount(nextValue);
                    }}
                  />
                ) : (
                  <Input
                    id="payment-amount"
                    type="number"
                    min="0.01"
                    max="99999999.99"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(event) => {
                      amountEdited.current = true;
                      setAmount(event.target.value);
                    }}
                  />
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="payment-date">{tr("Payment date (Dubai)")}</Label>
                {glass ? (
                  <GlassInput
                    id="payment-date"
                    type="date"
                    size="lg"
                    required
                    max={schoolDate()}
                    value={paidOn}
                    className="aura-overlay-input"
                    onValueChange={setPaidOn}
                  />
                ) : (
                  <Input
                    id="payment-date"
                    type="date"
                    required
                    max={schoolDate()}
                    value={paidOn}
                    onChange={(event) => setPaidOn(event.target.value)}
                  />
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="payment-description">{tr("Note / reference")}</Label>
                {glass ? (
                  <GlassInput
                    id="payment-description"
                    size="lg"
                    maxLength={500}
                    placeholder={tr("Tuition payment")}
                    value={description}
                    className="aura-overlay-input"
                    onValueChange={setDescription}
                  />
                ) : (
                  <Input
                    id="payment-description"
                    maxLength={500}
                    placeholder={tr("Tuition payment")}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                )}
              </div>
            </fieldset>
            {glass ? (
              <GlassButton
                type="submit"
                variant="filled"
                loading={saving}
                disabled={saving || details.billing.defaultLessonPrice <= 0}
                className="min-h-11"
              >
                {saving
                  ? tr("Recording…")
                  : pendingPayment.current
                    ? tr("Retry same payment")
                    : tr("Record payment")}
              </GlassButton>
            ) : (
              <Button
                type="submit"
                disabled={saving || details.billing.defaultLessonPrice <= 0}
                className="rounded-xl bg-[#173c5a]"
              >
                {saving
                  ? tr("Recording…")
                  : pendingPayment.current
                    ? tr("Retry same payment")
                    : tr("Record payment")}
              </Button>
            )}
          </form>
          <section>
            <h3 className="font-semibold">{tr("Lesson coverage")}</h3>
            <LessonCoverageList lessons={details.lessons} />
          </section>
          <section>
            <h3 className="font-semibold">{tr("Payment history")}</h3>
            {!details.payments.length ? (
              <p className={`mt-3 text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}>
                {tr("No payments recorded yet.")}
              </p>
            ) : (
              <div className="mt-2 max-h-64 overflow-y-auto">
                {details.payments.map((payment) => (
                  <div
                    key={payment.id}
                    className={`flex justify-between gap-4 border-b py-3 text-sm ${glass ? "border-[var(--lg-separator)]" : "border-slate-100"}`}
                  >
                    <div>
                      <p>{tr(billingDate(intlLocale, payment.paidAt))}</p>
                      <p className={`mt-1 ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}>
                        {payment.description}
                      </p>
                    </div>
                    <p className="font-semibold">{formatManualPrice(payment, intlLocale)}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );

  if (glass) {
    return (
      <>
        <GlassButton
          type="button"
          size="sm"
          className="min-h-11"
          onClick={() => handleOpenChange(true)}
        >
          {tr("Payments")}
        </GlassButton>
        <GlassModal
          open={open}
          onOpenChange={handleOpenChange}
          size="lg"
          dismissible={!saving}
          className="aura-glass-overlay-modal"
          style={{ "--lg-modal-width": "896px" } as CSSProperties}
        >
          <GlassModal.Header>
            <GlassModal.Title>
              {name} · {billing.className ?? tr("Cohort billing")}
            </GlassModal.Title>
            <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={saving} />
          </GlassModal.Header>
          <GlassModal.Body className="aura-overlay-body">
            <p className="aura-overlay-description">
              {tr(
                "Payments cover same-currency lessons in date order. Cancelled lessons and excused absences aren’t charged.",
              )}
            </p>
            {modalBody}
          </GlassModal.Body>
        </GlassModal>
      </>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-xl">
          {tr("Payments")}
        </Button>
      </DialogTrigger>
      <DialogContent
        closeLabel={tr("Close")}
        className="max-h-[90vh] overflow-y-auto rounded-3xl sm:max-w-4xl"
      >
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {name} · {billing.className ?? tr("Cohort billing")}
          </DialogTitle>
          <DialogDescription>
            {tr(
              "Payments cover same-currency lessons in date order. Cancelled lessons and excused absences aren’t charged.",
            )}
          </DialogDescription>
        </DialogHeader>
        {modalBody}
      </DialogContent>
    </Dialog>
  );
}

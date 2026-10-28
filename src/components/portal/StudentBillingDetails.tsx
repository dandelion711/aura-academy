import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useEffect, useRef, useState, type FormEvent } from "react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

function billingDate(intlLocale: string, value: string) {
  if (!value) return "No lessons covered";
  return formatDisplayDate(value, intlLocale);
}

export function LessonCoverageList({ lessons }: { lessons: LessonCoverage[] }) {
  const { tr, intlLocale } = usePortalI18n();
  const [displayZone, setDisplayZone] = useState("UTC");
  useEffect(() => {
    setDisplayZone(browserTimezone());
  }, []);

  const [limit, setLimit] = useState(12);
  if (!lessons.length)
    return (
      <p className="py-4 text-sm text-slate-500">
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
            <tr className="border-b text-slate-500">
              <th className="py-3">{tr("Lesson ({value0})", { value0: displayZone })}</th>
              <th>{tr("Price")}</th>
              <th>{tr("Applied")}</th>
              <th>{tr("Coverage")}</th>
            </tr>
          </thead>
          <tbody>
            {lessons.slice(0, limit).map((lesson) => (
              <tr key={lesson.lessonId} className="border-b border-slate-100">
                <td className="py-3 pr-3">
                  <p className="font-medium">
                    {scheduleTime(lesson.startsAt, displayZone, intlLocale)}
                  </p>
                  <p className="mt-1 text-slate-500">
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
                    {lesson.status === "opening_coverage"
                      ? tr("Previously covered")
                      : lesson.status.replaceAll("_", " ")}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit < lessons.length && (
        <Button
          variant="outline"
          className="mt-4 rounded-xl"
          onClick={() => setLimit((value) => value + 24)}
        >
          {tr("Show more lessons (")}
          {lessons.length - limit} {tr("remaining)")}
        </Button>
      )}
    </div>
  );
}

export function BillingTotals({ details }: { details: BillingDetails }) {
  const { tr, intlLocale } = usePortalI18n();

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
          [tr("Unallocated credit"), totalLabel("credit")],
          [tr("Due for started lessons"), totalLabel("outstanding")],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-slate-50 p-3">
            <p className="text-sm text-slate-500">{tr(label)}</p>
            <p className="mt-2 font-semibold">{value}</p>
          </div>
        ))}
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-sm text-slate-500">{tr("Covered lessons")}</p>
          <p className="mt-2 font-semibold">
            {summaries.reduce((total, item) => total + item.summary.coveredLessons, 0)}
          </p>
        </div>
      </div>
      {unusedCredit.map(({ currency, summary }) => (
        <p key={currency} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          {tr(
            "{amount} remains as credit because there are no unpaid {currency} lessons. It will apply automatically when an eligible {currency} lesson is added.",
            {
              amount: formatManualPrice({ amount: summary.credit, currency }, intlLocale),
              currency,
            },
          )}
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
      toast.error(tr("Enter a positive amount with at most two decimal places"));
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

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!saving) {
          if (value) {
            amountEdited.current = false;
            if (!pendingPayment.current) setAmount(details ? defaultPaymentAmount(details) : "");
          }
          setOpen(value);
        }
      }}
    >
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
              "Payments cover enrolled lessons across all courses in the same currency in date order. Cancelled lessons and excused absences are not charged.",
            )}
          </DialogDescription>
        </DialogHeader>
        {loading && (
          <p className="py-6 text-sm" role="status">
            {tr("Loading billing…")}
          </p>
        )}
        {error && (
          <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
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
            <Button
              variant="outline"
              size="sm"
              className="ml-3"
              disabled={saving}
              onClick={() => setRevision((value) => value + 1)}
            >
              {tr("Reload billing")}
            </Button>
          </div>
        )}
        {details && !loading && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-[#173c5a] p-4 text-white">
              <p className="text-sm text-sky-100">
                {tr("Paid through · calculated automatically")}
              </p>
              <p className="mt-1 text-2xl">
                {tr(billingDate(intlLocale, details.billing.paidThrough))}
              </p>
              {details.billing.openingPaidThrough && (
                <p className="mt-2 text-sm text-sky-100">
                  {tr("Opening coverage through")}{" "}
                  {tr(billingDate(intlLocale, details.billing.openingPaidThrough))}{" "}
                  {tr("was carried over from the previous billing system.")}
                </p>
              )}
            </div>
            <BillingTotals details={details} />
            {!!details.unassignedPayments?.length && (
              <div className="rounded-xl bg-amber-50 p-4 text-sm">
                <p className="font-semibold">{tr("Payments awaiting a cohort")}</p>
                <p>
                  {tr(
                    "These receipts have not been allocated. Assigning one here applies its credit only to",
                  )}{" "}
                  {billing.className ?? tr("this cohort")}.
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
                            error instanceof Error ? error.message : "Could not assign receipt",
                          );
                        } finally {
                          setSaving(false);
                        }
                      }}
                    >
                      {tr("Assign to this cohort")}
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 p-4">
              <h3 className="font-semibold">{tr("Add payment")}</h3>
              {details.billing.defaultLessonPrice <= 0 && (
                <p className="text-sm text-amber-700">
                  {tr("Set the lesson price before recording a payment.")}
                </p>
              )}
              {!canUseSupabase() && (
                <p className="text-sm text-slate-500">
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
                    {tr("Amount (")}
                    {details.billing.currency})
                  </Label>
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
                </div>
                <div className="space-y-2">
                  <Label htmlFor="payment-date">{tr("Payment date (Dubai)")}</Label>
                  <Input
                    id="payment-date"
                    type="date"
                    required
                    max={schoolDate()}
                    value={paidOn}
                    onChange={(event) => setPaidOn(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="payment-description">{tr("Note / reference")}</Label>
                  <Input
                    id="payment-description"
                    maxLength={500}
                    placeholder={tr("Tuition payment")}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </div>
              </fieldset>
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
            </form>
            <section>
              <h3 className="font-semibold">{tr("Lesson coverage")}</h3>
              <p className="mt-1 text-sm text-slate-500">
                {tr(
                  "Coverage extends only through scheduled lessons. Credit carries forward when more lessons are added.",
                )}
              </p>
              <LessonCoverageList lessons={details.lessons} />
            </section>
            <section>
              <h3 className="font-semibold">{tr("Payment history")}</h3>
              {!details.payments.length ? (
                <p className="mt-3 text-sm text-slate-500">{tr("No payments recorded yet.")}</p>
              ) : (
                <div className="mt-2 max-h-64 overflow-y-auto">
                  {details.payments.map((payment) => (
                    <div
                      key={payment.id}
                      className="flex justify-between gap-4 border-b border-slate-100 py-3 text-sm"
                    >
                      <div>
                        <p>{tr(billingDate(intlLocale, payment.paidAt))}</p>
                        <p className="mt-1 text-slate-500">{payment.description}</p>
                      </div>
                      <p className="font-semibold">{formatManualPrice(payment, intlLocale)}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

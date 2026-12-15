import { discountFromPrices } from "@/lib/billing";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { calendarMonthDays, formatDisplayDate } from "@/lib/date-time";
import { StudentBillingDetailsDialog } from "./StudentBillingDetails";
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { toast } from "sonner";
import type { ClassRecord, StudentRecord, TeacherRecord } from "@/lib/portal-data";
import {
  formatManualPrice,
  formatPriceTotals,
  type LessonEarning,
  type StudentBilling,
  type StudentBillingSaveOptions,
  type TeacherPaymentTerms,
} from "@/lib/portal-workflows";
import { ExpandableDataSection, PaginatedDataSection } from "./ExpandableDataSection";
import { Button } from "@/components/ui/button";
import {
  GlassButton,
  GlassInput,
  GlassModal,
  GlassSegmentedControl,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { useStudentGlass } from "./StudentPortalShared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CurrencySelect } from "./CurrencySelect";
import { currencyDigits } from "@/lib/course-platform/currencies";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white/80 shadow-none";

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`portal-card rounded-[22px] p-5 sm:p-6 ${className}`}>{children}</div>;
}

function dateLabel(intlLocale: string, value: string) {
  return formatDisplayDate(value, intlLocale);
}

function dateKey(date: Date) {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function inputDate(value: string) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : dateKey(date);
}

function TeacherTermsDialog({
  teacher,
  classes,
  terms,
  onSave,
}: {
  teacher: TeacherRecord;
  classes: ClassRecord[];
  terms: TeacherPaymentTerms;
  onSave: (terms: TeacherPaymentTerms) => Promise<void>;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currencies, setCurrencies] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<TeacherPaymentTerms["status"]>(terms.status);
  const teacherCohorts = classes
    .filter((classRecord) => classRecord.teacherIds.includes(teacher.id))
    .map((classRecord) => ({
      classRecord,
      subjectNames: classRecord.subjects
        .filter((subject) =>
          subject.assignments.some(
            (assignment) => assignment.teacherId === teacher.id && assignment.status === "active",
          ),
        )
        .map((subject) => subject.name),
    }));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      const parsedRates = teacherCohorts.map(({ classRecord }) => {
        return [
          classRecord.id,
          {
            amount: Number(form.get(`rate-${classRecord.id}`)),
            currency:
              currencies[classRecord.id] ?? terms.cohortRates[classRecord.id]?.currency ?? "USD",
          },
        ] as const;
      });
      await onSave({
        ...terms,
        cohortRates: {
          ...terms.cohortRates,
          ...Object.fromEntries(parsedRates),
        },
        nextPayDate: String(form.get("nextPayDate")),
        status: glass ? status : (String(form.get("status")) as TeacherPaymentTerms["status"]),
      });
      setOpen(false);
      toast.success(tr("{value0}’s payment terms updated", { value0: teacher.name }));
    } catch (error) {
      toast.error(
        tr(error instanceof Error ? error.message : tr("Could not update payment terms")),
      );
    } finally {
      setSaving(false);
    }
  };
  const formContent = (
    <form onSubmit={submit} className={glass ? "space-y-4" : "mt-3 space-y-4"}>
      <div className="space-y-3">
        <Label>{tr("Cohort rates per 60 minutes")}</Label>
        {teacherCohorts.length ? (
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {teacherCohorts.map(({ classRecord, subjectNames }) => (
              <div
                key={classRecord.id}
                className={
                  glass
                    ? "grid gap-3 rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3"
                    : "grid gap-3 rounded-2xl bg-slate-50 p-3"
                }
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{classRecord.name}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {subjectNames.length ? subjectNames.join(" · ") : tr("No subject assigned yet")}
                  </p>
                </div>
                {glass ? (
                  <GlassInput
                    name={`rate-${classRecord.id}`}
                    aria-label={tr("{value0} hourly rate", { value0: classRecord.name })}
                    type="number"
                    size="lg"
                    required
                    min={0}
                    step={
                      10 **
                      -currencyDigits(
                        currencies[classRecord.id] ??
                          terms.cohortRates[classRecord.id]?.currency ??
                          "USD",
                      )
                    }
                    defaultValue={String(terms.cohortRates[classRecord.id]?.amount ?? 0)}
                    className="aura-overlay-input"
                  />
                ) : (
                  <Input
                    name={`rate-${classRecord.id}`}
                    aria-label={tr("{value0} hourly rate", { value0: classRecord.name })}
                    type="number"
                    required
                    min={0}
                    step={
                      10 **
                      -currencyDigits(
                        currencies[classRecord.id] ??
                          terms.cohortRates[classRecord.id]?.currency ??
                          "USD",
                      )
                    }
                    defaultValue={terms.cohortRates[classRecord.id]?.amount ?? 0}
                    className={fieldClass}
                  />
                )}
                <CurrencySelect
                  label={`${tr("Currency")} · ${classRecord.name}`}
                  value={
                    currencies[classRecord.id] ??
                    terms.cohortRates[classRecord.id]?.currency ??
                    "USD"
                  }
                  onChange={(currency) =>
                    setCurrencies((current) => ({ ...current, [classRecord.id]: currency }))
                  }
                  className={`${fieldClass} w-full border px-3 py-2 text-sm`}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
            {tr("Add this teacher to a cohort before setting a rate.")}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Label>{tr("Next pay date")}</Label>
        {glass ? (
          <GlassInput
            name="nextPayDate"
            type="date"
            size="lg"
            required
            defaultValue={inputDate(terms.nextPayDate)}
            className="aura-overlay-input"
          />
        ) : (
          <Input
            name="nextPayDate"
            type="date"
            required
            defaultValue={inputDate(terms.nextPayDate)}
            className={fieldClass}
          />
        )}
      </div>
      <div className="space-y-2">
        <Label>{tr("Payment status")}</Label>
        {glass ? (
          <GlassClassSelect
            label={tr("Payment status")}
            value={status}
            onValueChange={(value) => setStatus(value as TeacherPaymentTerms["status"])}
            options={[
              { value: "active", label: tr("Active") },
              { value: "on_hold", label: tr("On hold") },
            ]}
          />
        ) : (
          <Select name="status" defaultValue={terms.status}>
            <SelectTrigger className={fieldClass}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">{tr("Active")}</SelectItem>
              <SelectItem value="on_hold">{tr("On hold")}</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>
      {glass ? (
        <GlassButton
          type="submit"
          variant="filled"
          loading={saving}
          disabled={saving}
          className="w-full justify-center"
        >
          {saving ? tr("Saving…") : tr("Save payment terms")}
        </GlassButton>
      ) : (
        <Button disabled={saving} type="submit" className="h-11 w-full rounded-xl bg-[#173c5a]">
          {saving ? tr("Saving…") : tr("Save payment terms")}
        </Button>
      )}
    </form>
  );
  if (glass) {
    return (
      <>
        <GlassButton
          type="button"
          size="sm"
          icon={<Pencil className="h-3.5 w-3.5" />}
          onClick={() => {
            setCurrencies({});
            setStatus(terms.status);
            setOpen(true);
          }}
        >
          {tr("Edit terms")}
        </GlassButton>
        <GlassModal
          open={open}
          onOpenChange={(nextOpen) => {
            if (nextOpen) {
              setCurrencies({});
              setStatus(terms.status);
            }
            setOpen(nextOpen);
          }}
          role="dialog"
          size="lg"
          className="aura-glass-overlay-modal"
        >
          <GlassModal.Header>
            <GlassModal.Title>{tr("Teacher payment")}</GlassModal.Title>
            <GlassModal.Close aria-label={tr("Close")} data-side="far" />
          </GlassModal.Header>
          <GlassModal.Body className="aura-overlay-body">
            <p className="aura-overlay-description">{teacher.name}</p>
            {formContent}
          </GlassModal.Body>
        </GlassModal>
      </>
    );
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setCurrencies({});
          setStatus(terms.status);
        }
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-full">
          <Pencil className="mr-1 h-3.5 w-3.5" /> {tr("Edit terms")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tr("Close")} className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {tr("Teacher payment")}
          </DialogTitle>
          <DialogDescription>{teacher.name}</DialogDescription>
        </DialogHeader>
        {formContent}
      </DialogContent>
    </Dialog>
  );
}

function StudentBillingDialog({
  student,
  billing,
  onSave,
}: {
  student: StudentRecord;
  billing: StudentBilling;
  onSave: (billing: StudentBilling, options?: StudentBillingSaveOptions) => Promise<void>;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingBilling, setPendingBilling] = useState<StudentBilling | null>(null);
  const [currencyScope, setCurrencyScope] =
    useState<StudentBillingSaveOptions["currencyScope"]>("future");
  const [lessonCount, setLessonCount] = useState("1");
  const [defaultPrice, setDefaultPrice] = useState(() => String(billing.defaultLessonPrice));
  const [discountedPrice, setDiscountedPrice] = useState(() =>
    String(billing.discountedLessonPrice),
  );
  const [currency, setCurrency] = useState(billing.currency);
  const discountPercent = discountFromPrices(Number(defaultPrice), Number(discountedPrice));

  useEffect(() => {
    if (!open) return;
    setPendingBilling(null);
    setCurrencyScope("future");
    setLessonCount("1");
    setDefaultPrice(String(billing.defaultLessonPrice));
    setDiscountedPrice(String(billing.discountedLessonPrice));
    setCurrency(billing.currency);
  }, [billing.currency, billing.defaultLessonPrice, billing.discountedLessonPrice, open]);

  const persist = async (nextBilling: StudentBilling, options?: StudentBillingSaveOptions) => {
    setSaving(true);
    try {
      await onSave(nextBilling, options);
      setOpen(false);
      toast.success(tr("{value0}’s billing updated", { value0: student.name }));
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not update billing")));
    } finally {
      setSaving(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (Number(defaultPrice) <= 0) {
      toast.error(tr("Default lesson price must be greater than zero"));
      return;
    }
    if (Number(discountedPrice) > Number(defaultPrice)) {
      toast.error(tr("The discounted price cannot exceed the default price"));
      return;
    }
    const nextBilling = {
      ...billing,
      defaultLessonPrice: Number(defaultPrice),
      discountedLessonPrice: Number(discountedPrice),
      currency,
      discountPercent,
    };
    if (nextBilling.currency.trim().toLowerCase() !== billing.currency.trim().toLowerCase()) {
      setPendingBilling(nextBilling);
      return;
    }
    await persist(nextBilling);
  };
  const confirmCurrencyChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pendingBilling) return;
    const count = Number(lessonCount);
    if (currencyScope === "next_lessons" && (!Number.isInteger(count) || count <= 0)) {
      toast.error(tr("Enter a positive whole number of lessons"));
      return;
    }
    await persist(pendingBilling, {
      currencyScope,
      ...(currencyScope === "next_lessons" ? { lessonCount: count } : {}),
    });
  };
  const descriptionText = tr(
    "Edit lesson pricing for {student} in {cohort}. Other cohorts keep their own rates.",
    {
      student: student.name,
      cohort: billing.className ?? tr("this cohort"),
    },
  );
  const formContent = pendingBilling ? (
    <form onSubmit={confirmCurrencyChange} className={glass ? "space-y-4" : "mt-3 space-y-4"}>
      <div className="rounded-2xl bg-amber-50 p-4">
        <p className="font-semibold text-amber-950">
          {tr("Where should {from} change to {to}?", {
            from: billing.currency,
            to: pendingBilling.currency,
          })}
        </p>
        <p className="mt-1 text-xs text-amber-800">
          {tr("Amounts stay the same numerically — only the currency changes.")}
        </p>
      </div>
      <div className="space-y-2">
        {[
          {
            value: "future" as const,
            title: tr("All future unpaid lessons"),
            body: tr("Keep funded lessons and existing payments in their original currencies."),
          },
          {
            value: "next_lessons" as const,
            title: tr("A certain number of lessons"),
            body: tr("Apply the new price and currency only to the next upcoming lessons."),
          },
        ].map((option) => (
          <label
            key={option.value}
            className={`block cursor-pointer rounded-2xl border p-3 ${
              currencyScope === option.value
                ? glass
                  ? "border-[var(--lg-fill)] bg-[var(--lg-highlight)]"
                  : "border-[#173c5a] bg-sky-50"
                : glass
                  ? "border-[var(--lg-separator)] bg-[var(--lg-within)]"
                  : "border-slate-200"
            }`}
          >
            <span className="flex items-start gap-3">
              <input
                type="radio"
                name="currencyScope"
                value={option.value}
                checked={currencyScope === option.value}
                onChange={() => setCurrencyScope(option.value)}
                className="mt-1"
              />
              <span>
                <span className="block text-sm font-semibold">{option.title}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{option.body}</span>
              </span>
            </span>
          </label>
        ))}
      </div>
      {currencyScope === "next_lessons" && (
        <div className="space-y-2">
          <Label htmlFor="currency-lesson-count">{tr("Number of upcoming lessons")}</Label>
          {glass ? (
            <GlassInput
              id="currency-lesson-count"
              type="number"
              size="lg"
              min="1"
              step="1"
              required
              value={lessonCount}
              onValueChange={setLessonCount}
              className="aura-overlay-input"
            />
          ) : (
            <Input
              id="currency-lesson-count"
              type="number"
              min="1"
              step="1"
              required
              value={lessonCount}
              onChange={(event) => setLessonCount(event.target.value)}
              className={fieldClass}
            />
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {glass ? (
          <>
            <GlassButton
              type="button"
              disabled={saving}
              onClick={() => setPendingBilling(null)}
              className="w-full justify-center"
            >
              {tr("Back")}
            </GlassButton>
            <GlassButton
              type="submit"
              variant="filled"
              loading={saving}
              disabled={saving}
              className="w-full justify-center"
            >
              {saving ? tr("Saving…") : tr("Apply currency change")}
            </GlassButton>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              className="h-11 rounded-xl"
              onClick={() => setPendingBilling(null)}
            >
              {tr("Back")}
            </Button>
            <Button disabled={saving} type="submit" className="h-11 rounded-xl bg-[#173c5a]">
              {saving ? tr("Saving…") : tr("Apply currency change")}
            </Button>
          </>
        )}
      </div>
    </form>
  ) : (
    <form onSubmit={submit} className={glass ? "space-y-4" : "mt-3 space-y-4"}>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>{tr("Default price")}</Label>
          {glass ? (
            <GlassInput
              name="defaultLessonPrice"
              type="number"
              size="lg"
              required
              aria-label={tr("Default price")}
              min={0}
              step={10 ** -currencyDigits(currency)}
              value={defaultPrice}
              onValueChange={setDefaultPrice}
              className="aura-overlay-input"
            />
          ) : (
            <Input
              name="defaultLessonPrice"
              type="number"
              required
              aria-label={tr("Default price")}
              min={0}
              step={10 ** -currencyDigits(currency)}
              value={defaultPrice}
              onChange={(event) => setDefaultPrice(event.target.value)}
              className={fieldClass}
            />
          )}
        </div>
        <div className="space-y-2">
          <Label>{tr("Discounted price")}</Label>
          {glass ? (
            <GlassInput
              name="discountedLessonPrice"
              type="number"
              size="lg"
              required
              aria-label={tr("Discounted price")}
              min={0}
              max={defaultPrice}
              step={10 ** -currencyDigits(currency)}
              value={discountedPrice}
              onValueChange={setDiscountedPrice}
              className="aura-overlay-input"
            />
          ) : (
            <Input
              name="discountedLessonPrice"
              type="number"
              required
              aria-label={tr("Discounted price")}
              min={0}
              max={defaultPrice}
              step={10 ** -currencyDigits(currency)}
              value={discountedPrice}
              onChange={(event) => setDiscountedPrice(event.target.value)}
              className={fieldClass}
            />
          )}
        </div>
      </div>
      <div className="space-y-2">
        <Label>{tr("Currency")}</Label>
        <CurrencySelect
          label="Currency"
          value={currency}
          onChange={setCurrency}
          className={`${fieldClass} w-full border px-3 py-2 text-sm`}
        />
      </div>
      <div
        className={
          glass
            ? "flex items-center justify-between rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3"
            : "flex items-center justify-between rounded-2xl bg-slate-50 p-3"
        }
      >
        <span className="text-xs text-slate-500">{tr("Calculated discount")}</span>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
          {discountPercent}%
        </span>
      </div>
      <p className="text-sm text-slate-500">
        {tr(
          "New prices apply only to future unpaid lessons. Started and paid lessons keep their agreed price.",
        )}
      </p>
      {glass ? (
        <GlassButton
          type="submit"
          variant="filled"
          loading={saving}
          disabled={saving}
          className="w-full justify-center"
        >
          {saving ? tr("Saving…") : tr("Save billing")}
        </GlassButton>
      ) : (
        <Button disabled={saving} type="submit" className="h-11 w-full rounded-xl bg-[#173c5a]">
          {saving ? tr("Saving…") : tr("Save billing")}
        </Button>
      )}
    </form>
  );
  if (glass) {
    return (
      <>
        <GlassButton
          type="button"
          size="sm"
          icon={<Pencil className="h-4 w-4" />}
          className="aura-glass-icon"
          aria-label={tr("Edit {value0} billing", { value0: student.name })}
          onClick={() => setOpen(true)}
        />
        <GlassModal
          open={open}
          onOpenChange={(value) => {
            setOpen(value);
            if (!value) setPendingBilling(null);
          }}
          role="dialog"
          size="lg"
          className="aura-glass-overlay-modal"
        >
          <GlassModal.Header>
            <GlassModal.Title>{tr("Student billing")}</GlassModal.Title>
            <GlassModal.Close aria-label={tr("Close")} data-side="far" />
          </GlassModal.Header>
          <GlassModal.Body className="aura-overlay-body">
            <p className="aura-overlay-description">{descriptionText}</p>
            {formContent}
          </GlassModal.Body>
        </GlassModal>
      </>
    );
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) setPendingBilling(null);
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-xl"
          aria-label={tr("Edit {value0} billing", { value0: student.name })}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tr("Close")} className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {tr("Student billing")}
          </DialogTitle>
          <DialogDescription>{descriptionText}</DialogDescription>
        </DialogHeader>
        {formContent}
      </DialogContent>
    </Dialog>
  );
}

type DayTone = "complete" | "partial" | "cancelled" | "scheduled";

function dayTone(records: LessonEarning[]): DayTone {
  if (records.every((item) => item.status === "cancelled")) return "cancelled";
  if (records.some((item) => item.status === "cancelled")) return "partial";
  if (records.every((item) => item.status === "scheduled")) return "scheduled";
  return "complete";
}

const calendarTone: Record<DayTone, string> = {
  complete: "bg-emerald-500 text-white shadow-sm",
  partial: "bg-amber-400 text-white shadow-sm",
  cancelled: "bg-red-500 text-white shadow-sm",
  scheduled: "border border-sky-200 bg-sky-50 text-sky-700",
};

function PaymentCalendar({
  month,
  onMonthChange,
  records,
  selectedDate,
  onDateSelect,
}: {
  month: Date;
  onMonthChange: (month: Date) => void;
  records: LessonEarning[];
  selectedDate: string | null;
  onDateSelect: (date: string) => void;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const recordsByDate = useMemo(() => {
    const map = new Map<string, LessonEarning[]>();
    records.forEach((record) => {
      const key = record.startsAt.slice(0, 10);
      map.set(key, [...(map.get(key) ?? []), record]);
    });
    return map;
  }, [records]);
  const days = calendarMonthDays(month);

  return (
    <Panel>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-800">
            {month.toLocaleDateString(intlLocale, { month: "long", year: "numeric" })}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <GlassButton
            type="button"
            icon={<ChevronLeft className="h-4 w-4" />}
            aria-label={tr("Previous month")}
            onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            className="aura-glass-icon aura-calendar-nav"
          />
          <GlassButton
            type="button"
            className="aura-calendar-today"
            onClick={() => {
              const today = new Date();
              onMonthChange(new Date(today.getFullYear(), today.getMonth(), 1));
              const todayKey = dateKey(today);
              if (recordsByDate.has(todayKey)) onDateSelect(todayKey);
            }}
          >
            {tr("Today")}
          </GlassButton>
          <GlassButton
            type="button"
            icon={<ChevronRight className="h-4 w-4" />}
            aria-label={tr("Next month")}
            onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            className="aura-glass-icon aura-calendar-nav"
          />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {[tr("Mon"), tr("Tue"), tr("Wed"), tr("Thu"), tr("Fri"), tr("Sat"), tr("Sun")].map(
          (day) => (
            <span key={day} className="pb-2 text-[10px] font-semibold uppercase text-slate-400">
              {tr(day)}
            </span>
          ),
        )}
        {days.map((day) => {
          const key = dateKey(day);
          const dayRecords = recordsByDate.get(key) ?? [];
          const tone = dayRecords.length ? dayTone(dayRecords) : null;
          const inMonth = day.getMonth() === month.getMonth();
          return (
            <button
              type="button"
              key={key}
              disabled={!dayRecords.length}
              onClick={() => onDateSelect(key)}
              aria-label={
                tone
                  ? `${day.toLocaleDateString(intlLocale, { month: "long", day: "numeric" })}, ${tr(tone)}`
                  : undefined
              }
              className={`portal-record-hover relative mx-auto flex h-11 w-11 items-center justify-center rounded-xl text-xs transition-[background-color,color,box-shadow,translate] ${
                glass ? "portal-calendar-day " : ""
              }${
                tone
                  ? `${calendarTone[tone]} ${selectedDate === key ? "ring-2 ring-[#173c5a] ring-offset-2" : ""}`
                  : inMonth
                    ? "text-slate-600"
                    : "text-slate-300"
              }`}
            >
              {day.getDate()}
              {dayRecords.length > 1 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-white bg-[#173c5a] px-0.5 text-[8px] text-white">
                  {dayRecords.length}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-4">
        {[
          ["bg-emerald-500", tr("Completed")],
          ["bg-amber-400", tr("Some cancelled")],
          ["bg-red-500", tr("All cancelled")],
          ["bg-sky-100", tr("Scheduled")],
        ].map(([tone, label]) => (
          <span key={label} className="flex items-center gap-2 text-[11px] text-slate-500">
            <span className={`h-2 w-2 rounded-full ${tone}`} /> {tr(label)}
          </span>
        ))}
      </div>
    </Panel>
  );
}

export function PaymentsWorkspace({
  role,
  currentTeacherId,
  classes,
  teachers,
  students,
  terms,
  earnings,
  billing,
  onUpdateTeacherTerms,
  onUpdateStudentBilling,
  onBillingRefresh,
}: {
  role: "teacher" | "admin";
  currentTeacherId?: string;
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  terms: TeacherPaymentTerms[];
  earnings: LessonEarning[];
  billing: StudentBilling[];
  onUpdateTeacherTerms: (terms: TeacherPaymentTerms) => Promise<void>;
  onUpdateStudentBilling: (
    billing: StudentBilling,
    options?: StudentBillingSaveOptions,
  ) => Promise<void>;
  onBillingRefresh: (billing: StudentBilling) => void;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const [cohortId, setCohortId] = useState("");
  const cohortBilling = billing.filter((account) => !cohortId || account.classId === cohortId);
  const [section, setSection] = useState<"teacher" | "student">("teacher");
  const [selectedTeacherId, setSelectedTeacherId] = useState(
    currentTeacherId ?? teachers[0]?.id ?? "",
  );
  const [month, setMonth] = useState(() => {
    const latest = earnings[0] ? new Date(earnings[0].startsAt) : new Date();
    return new Date(latest.getFullYear(), latest.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const activeTeacherId =
    role === "teacher" ? (currentTeacherId ?? teachers[0]?.id) : selectedTeacherId;
  const activeTeacher = teachers.find((item) => item.id === activeTeacherId);
  const activeSpecialties = activeTeacher
    ? [
        ...new Set(
          classes.flatMap((classRecord) =>
            classRecord.subjects.flatMap((subject) =>
              subject.assignments.some(
                (assignment) =>
                  assignment.teacherId === activeTeacher.id && assignment.status === "active",
              )
                ? [subject.name]
                : [],
            ),
          ),
        ),
      ]
    : [];
  const activeTerms = terms.find((item) => item.teacherId === activeTeacherId);
  const monthRecords = earnings.filter((item) => {
    const date = new Date(item.startsAt);
    return (
      item.teacherId === activeTeacherId &&
      (!cohortId || item.classId === cohortId) &&
      date.getFullYear() === month.getFullYear() &&
      date.getMonth() === month.getMonth()
    );
  });
  const selectedRecords = selectedDate
    ? monthRecords.filter((item) => item.startsAt.slice(0, 10) === selectedDate)
    : [];
  const classSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        classId: string;
        className: string;
        subjectNames: Set<string>;
        completed: number;
        cancelled: number;
        earnings: LessonEarning[];
      }
    >();
    monthRecords.forEach((record) => {
      const current = map.get(record.classId) ?? {
        classId: record.classId,
        className: record.className,
        subjectNames: new Set<string>(),
        completed: 0,
        cancelled: 0,
        earnings: [],
      };
      current.subjectNames.add(record.subjectName);
      if (record.status === "cancelled") current.cancelled += 1;
      if (record.status === "earned" || record.status === "paid") {
        current.completed += 1;
        current.earnings.push(record);
      }
      map.set(record.classId, current);
    });
    return [...map.values()].sort(
      (a, b) =>
        b.earnings.reduce((sum, record) => sum + record.amount, 0) -
        a.earnings.reduce((sum, record) => sum + record.amount, 0),
    );
  }, [monthRecords]);
  const monthEarned = formatPriceTotals(
    monthRecords
      .filter((record) => record.status === "earned" || record.status === "paid")
      .map((record) => ({ amount: record.amount, currency: record.currency })),
  );
  const cancelledCount = classSummaries.reduce((sum, item) => sum + item.cancelled, 0);

  useEffect(() => setSelectedDate(null), [activeTeacherId, month, cohortId]);

  return (
    <>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="portal-page-heading">
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            {role === "admin" ? tr("Finance operations") : tr("Your compensation")}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {role === "admin" ? tr("Payments & billing") : tr("Pay calendar")}
          </h1>
        </div>
        {role === "admin" &&
          (glass ? (
            <GlassSegmentedControl
              size="sm"
              aria-label={tr("Payments & billing")}
              value={section}
              onValueChange={(value) => setSection(value as "teacher" | "student")}
              items={[
                { value: "teacher", label: tr("Teacher payments") },
                { value: "student", label: tr("Student billing") },
              ]}
              className="portal-segmented-filter"
              style={
                {
                  "--lg-tab-width": "min(156px, calc((100vw - 64px) / 2))",
                } as CSSProperties
              }
            />
          ) : (
            <div className="flex rounded-xl bg-white/55 p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setSection("teacher")}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${section === "teacher" ? "bg-[#173c5a] text-white" : "text-slate-500"}`}
              >
                {tr("Teacher payments")}
              </button>
              <button
                type="button"
                onClick={() => setSection("student")}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${section === "student" ? "bg-[#173c5a] text-white" : "text-slate-500"}`}
              >
                {tr("Student billing")}
              </button>
            </div>
          ))}
      </div>

      {glass ? (
        <label className="student-heading-class mb-5 block max-w-sm">
          <span>{tr("Cohort")}</span>
          <GlassClassSelect
            label={tr("Cohort")}
            value={cohortId}
            onValueChange={setCohortId}
            options={[
              { value: "", label: tr("All cohorts") },
              ...classes.map((cohort) => ({ value: cohort.id, label: cohort.name })),
            ]}
          />
        </label>
      ) : (
        <label className="mb-5 block max-w-sm space-y-2 text-sm">
          {tr("Cohort")}
          <select
            value={cohortId}
            onChange={(event) => setCohortId(event.target.value)}
            className={`${fieldClass} w-full`}
          >
            <option value="">{tr("All cohorts")}</option>
            {classes.map((cohort) => (
              <option key={cohort.id} value={cohort.id}>
                {cohort.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {(role === "teacher" || section === "teacher") && activeTeacher && activeTerms && (
        <>
          <Panel className="mb-5">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              {role === "admin" ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  {glass ? (
                    <GlassClassSelect
                      label={tr("Teacher")}
                      value={selectedTeacherId}
                      onValueChange={setSelectedTeacherId}
                      options={teachers.map((teacher) => ({
                        value: teacher.id,
                        label: teacher.name,
                      }))}
                      className="min-w-64"
                    />
                  ) : (
                    <Select value={selectedTeacherId} onValueChange={setSelectedTeacherId}>
                      <SelectTrigger className={`${fieldClass} min-w-64`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {teachers.map((teacher) => (
                          <SelectItem key={teacher.id} value={teacher.id}>
                            {teacher.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <TeacherTermsDialog
                    teacher={activeTeacher}
                    classes={classes}
                    terms={activeTerms}
                    onSave={onUpdateTeacherTerms}
                  />
                </div>
              ) : (
                <div>
                  <p className="text-sm font-semibold">{activeTeacher.name}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {activeSpecialties.length
                      ? activeSpecialties.join(" · ")
                      : tr("No cohort specialties assigned")}
                  </p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-x-8 gap-y-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">
                    {tr("Month earned")}
                  </p>
                  <p className="mt-1 text-lg font-semibold text-slate-800">{monthEarned || "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">
                    {tr("Cancelled")}
                  </p>
                  <p className="mt-1 text-lg font-semibold text-slate-800">{cancelledCount}</p>
                </div>
              </div>
            </div>
          </Panel>

          <div className="mb-5 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
            <PaymentCalendar
              month={month}
              onMonthChange={setMonth}
              records={monthRecords}
              selectedDate={selectedDate}
              onDateSelect={setSelectedDate}
            />
            <Panel>
              {selectedDate ? (
                <>
                  <p className="text-sm font-semibold">{tr(dateLabel(intlLocale, selectedDate))}</p>
                  <div className="mt-5 space-y-3">
                    {selectedRecords.map((record) => (
                      <div
                        key={record.id}
                        className={
                          glass
                            ? "rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
                            : "rounded-2xl bg-white/65 p-4"
                        }
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium">{record.className}</p>
                            <p className="mt-0.5 text-[11px] font-medium text-sky-700">
                              {record.subjectName}
                            </p>
                            <p className="mt-1 text-xs text-slate-400">
                              {new Date(record.startsAt).toLocaleTimeString(intlLocale, {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}{" "}
                              · {record.durationMinutes} {tr("min")}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${
                              record.status === "cancelled"
                                ? "bg-red-100 text-red-700"
                                : record.status === "scheduled"
                                  ? "bg-sky-100 text-sky-700"
                                  : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {tr(
                              record.status === "earned" || record.status === "paid"
                                ? "completed"
                                : record.status,
                            )}
                          </span>
                        </div>
                        <p className="mt-4 text-sm font-semibold text-slate-800">
                          {formatManualPrice(
                            {
                              amount: record.status === "cancelled" ? 0 : record.amount,
                              currency: record.currency,
                            },
                            intlLocale,
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex min-h-72 flex-col items-center justify-center text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                  <p className="mt-4 text-sm font-semibold">{tr("Choose a calendar day")}</p>
                  <p className="mt-2 max-w-56 text-xs leading-5 text-slate-400">
                    {tr("Select a highlighted day to see its lessons and earnings.")}
                  </p>
                </div>
              )}
            </Panel>
          </div>

          <ExpandableDataSection
            title={tr("Earnings by cohort")}
            description={tr("{value0} summary", {
              value0: month.toLocaleDateString(intlLocale, { month: "long", year: "numeric" }),
            })}
            total={classSummaries.length}
            initialCount={4}
            renderContent={(visibleCount) => (
              <div>
                {classSummaries.slice(0, visibleCount).map((summary) => (
                  <div
                    data-record-reveal
                    key={summary.classId}
                    className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-slate-100 py-4 last:border-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-800">{summary.className}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {[...summary.subjectNames].join(" · ")} · {summary.completed}{" "}
                        {tr("completed ·")} {summary.cancelled} {tr("cancelled")}
                      </p>
                    </div>
                    <p className="text-base font-semibold text-slate-900">
                      {formatPriceTotals(
                        summary.earnings.map((record) => ({
                          amount: record.amount,
                          currency: record.currency,
                        })),
                        intlLocale,
                      ) || "—"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          />
        </>
      )}

      {role === "admin" && section === "student" && (
        <PaginatedDataSection
          title={tr("Student billing accounts")}
          total={cohortBilling.length}
          initialCount={5}
          renderContent={(visibleCount) => (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="pb-3">{tr("Student")}</th>
                    <th className="pb-3">{tr("Default price")}</th>
                    <th className="pb-3">{tr("Discounted price")}</th>
                    <th className="pb-3">{tr("Discount")}</th>
                    <th className="pb-3">{tr("Paid through")}</th>
                    <th className="pb-3">{tr("Status")}</th>
                    <th className="pb-3 text-right">{tr("Manage")}</th>
                  </tr>
                </thead>
                <tbody>
                  {cohortBilling.slice(0, visibleCount).map((account) => {
                    const student = students.find((item) => item.id === account.studentId);
                    if (!student) return null;
                    return (
                      <tr
                        data-record-reveal
                        key={`${student.id}-${account.classId}`}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="py-4">
                          <p className="text-sm font-medium">{student.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {account.className ??
                              classes.find((cohort) => cohort.id === account.classId)?.name ??
                              tr("Cohort")}
                          </p>
                        </td>
                        <td className="py-4 text-sm">
                          {formatManualPrice(
                            {
                              amount: account.defaultLessonPrice,
                              currency: account.currency,
                            },
                            intlLocale,
                          )}
                        </td>
                        <td className="py-4 text-sm font-medium text-slate-800">
                          {formatManualPrice(
                            {
                              amount: account.discountedLessonPrice,
                              currency: account.currency,
                            },
                            intlLocale,
                          )}
                        </td>
                        <td className="py-4 text-sm text-slate-500">{account.discountPercent}%</td>
                        <td className="py-4 text-sm text-slate-500">
                          {tr(dateLabel(intlLocale, account.paidThrough))}
                        </td>
                        <td className="py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${
                              account.status === "current"
                                ? "bg-emerald-100 text-emerald-700"
                                : account.status === "due_soon"
                                  ? "bg-amber-100 text-amber-700"
                                  : account.status === "not_set"
                                    ? "bg-slate-100 text-slate-600"
                                    : "bg-red-100 text-red-700"
                            }`}
                          >
                            {tr(
                              account.status === "not_set"
                                ? "Not priced"
                                : account.status.replace("_", " "),
                            )}
                          </span>
                        </td>
                        <td className="py-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            <StudentBillingDetailsDialog
                              name={student.name}
                              billing={account}
                              onRefresh={onBillingRefresh}
                            />
                            <StudentBillingDialog
                              student={student}
                              billing={account}
                              onSave={onUpdateStudentBilling}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        />
      )}
    </>
  );
}

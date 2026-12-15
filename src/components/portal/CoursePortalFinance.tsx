import { GlassSheet } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import {
  tuitionCoverageRecords,
  tuitionCoverageSummary,
  type BillingAccount,
  type CoverageRecord,
} from "@/lib/tuition-coverage";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { usePortalLocation } from "@/hooks/use-portal-location";
import { useEffect, useState } from "react";
import { browserTimezone } from "@/lib/course-platform/timezones";
import { formatDisplayDate } from "@/lib/date-time";
import { CalendarDays, WalletCards } from "lucide-react";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import { formatCourseMoney as money, localDateKey } from "@/lib/course-platform/portal-adapter";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { studentTuitionPrices } from "@/lib/course-platform/student-pricing";
import { useCompactViewport, useStudentGlass } from "./StudentPortalShared";
import { TuitionPrice } from "./TuitionPrice";

const card = "portal-card rounded-[22px] p-5 sm:p-6";
const date = (intlLocale: string, value: string) => formatDisplayDate(value, intlLocale);
const time = (intlLocale: string, value: string, timezone: string) =>
  new Date(value).toLocaleTimeString(intlLocale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
    timeZoneName: "short",
  });

const eventKindLabels: Record<string, string> = {
  receipt: "Payment",
  refund: "Refund",
  transfer: "Transfer",
  reversal: "Reversal",
  opening: "Opening balance",
};

const eventStatusLabels: Record<string, string> = {
  settled: "Completed",
  pending: "Pending",
  void: "Cancelled",
};

const sessionStatusLabels: Record<string, string> = {
  planned: "Scheduled",
  delivered: "Completed",
  cancelled: "Cancelled",
  awaiting_confirmation: "Awaiting confirmation",
};

function unspentAccountFunds(snapshot: CoursePortalSnapshot, account: BillingAccount) {
  if (Number.isFinite(account.sharedAccountFunds)) return account.sharedAccountFunds!;
  if (Number.isFinite(account.accountFunds)) return account.accountFunds;
  return account.coverage.reduce((sum, coverage) => {
    if (coverage.paid <= 0) return sum;
    const obligation = snapshot.state.obligations.find((item) => item.id === coverage.id);
    if (!obligation) return sum;
    const chargeable = obligation.sessionIds
      .map((id) => snapshot.state.sessions.find((session) => session.id === id))
      .filter(
        (session) =>
          session &&
          session.attendance?.[account.studentId]?.charge !== false &&
          (session.status !== "cancelled" || (session.exception && session.studentCharge)),
      );
    if (!chargeable.length) return sum;
    const undelivered = chargeable.filter((session) => session?.status === "planned").length;
    return sum + Math.round((coverage.paid * undelivered) / chargeable.length);
  }, account.credit);
}

function TuitionCoverageCalendar({
  account,
  records,
  displayZone,
}: {
  account: BillingAccount;
  records: CoverageRecord[];
  displayZone: string;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const compact = useCompactViewport();
  const useMobileSheet = glass && compact;

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const selectedRecords = selectedDate
    ? records.filter((record) => localDateKey(record.date) === selectedDate)
    : [];
  const selectedDateTitle = selectedDate ? date(intlLocale, selectedDate) : "";

  const renderSelectedDayRecords = () => (
    <div className="mt-2 divide-y divide-slate-100">
      {selectedRecords.map((record) => (
        <div key={record.key} className="py-3 first:pt-1 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-800">{record.subject}</p>
              <p className="mt-1 text-xs capitalize text-slate-400">
                {record.startsAt
                  ? tr("{value0} · {value1} tuition", {
                      value0: time(intlLocale, record.startsAt, displayZone),
                      value1: tr(record.basis),
                    })
                  : tr("{value0} tuition", { value0: tr(record.basis) })}
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${
                record.status === "covered"
                  ? "bg-emerald-100 text-emerald-700"
                  : record.status === "partial"
                    ? "bg-amber-100 text-amber-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {tr(record.status)}
            </span>
          </div>
          <p className="mt-3 text-xs tabular-nums text-slate-500">
            {money(record.coverage.paid, account.currency, intlLocale)} {tr("of")}{" "}
            {money(record.coverage.amount, account.currency, intlLocale)} {tr("covered")}
          </p>
        </div>
      ))}
    </div>
  );

  return (
    <section className={card}>
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
          <CalendarDays className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-slate-800">{tr("Tuition coverage")}</h2>
        </div>
      </div>
      {records.length ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(15rem,.9fr)]">
          <AttendanceCalendar
            mode="billing"
            selectedDate={selectedDate}
            entries={records.map((record) => ({
              date: record.date,
              status: record.status,
              label: `${record.subject} · ${tr(record.status)}`,
            }))}
            onDateSelect={setSelectedDate}
          />
          {!useMobileSheet && (
            <div className="rounded-2xl bg-white/60 p-4">
              {selectedRecords.length ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {selectedDateTitle}
                  </p>
                  {renderSelectedDayRecords()}
                </div>
              ) : (
                <div className="flex min-h-40 items-center justify-center text-center">
                  <div>
                    <CalendarDays className="mx-auto h-6 w-6 text-slate-300" />
                    <p className="mt-3 text-sm font-medium text-slate-600">
                      {tr("Choose a lesson date")}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {tr("Its tuition status will appear here.")}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-slate-400">{tr("No lessons billed yet.")}</p>
      )}
      {useMobileSheet && (
        <GlassSheet
          open={Boolean(selectedDate && selectedRecords.length)}
          onOpenChange={(open) => {
            if (!open) setSelectedDate(null);
          }}
          handle
          closeButton
          dismissible
          title={selectedDateTitle}
          className="portal-day-sheet"
        >
          {renderSelectedDayRecords()}
        </GlassSheet>
      )}
    </section>
  );
}

export function CourseBilling({ snapshot }: { snapshot: CoursePortalSnapshot }) {
  const { tr, intlLocale } = usePortalI18n();
  const [displayZone, setDisplayZone] = useState("UTC");
  useEffect(() => {
    setDisplayZone(browserTimezone());
  }, []);

  const { location } = usePortalLocation();
  const [selected, setSelected] = useState(
    () =>
      snapshot.state.courses.find(
        (c) => c.id === location.cohort || snapshot.identities[c.id] === location.cohort,
      )?.id ?? "",
  );
  useEffect(() => {
    if (!location.cohort) return;
    const match = snapshot.state.courses.find(
      (c) => c.id === location.cohort || snapshot.identities[c.id] === location.cohort,
    );
    if (match) setSelected(match.id);
  }, [location.cohort, snapshot.state.courses, snapshot.identities]);
  const { state, balances } = snapshot;
  const courseId = state.courses.some((c) => c.id === selected) ? selected : state.courses[0]?.id;
  const accounts = balances.filter((a) => a.courseId === courseId);
  const inWallet = (leg: { studentId: string; currency: string }) =>
    accounts.some(
      (account) => account.studentId === leg.studentId && account.currency === leg.currency,
    );
  const events = state.events
    .filter((e) => e.legs.some(inWallet))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="student-page-heading">
        <div className="portal-page-heading">
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            {tr("Account")}
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl">{tr("Billing & payments")}</h1>
          <p className="mt-2 text-sm text-slate-500">
            {tr("Funds in the same currency are shared across all your courses.")}
          </p>
        </div>
        <label className="student-heading-class">
          <span>{tr("Class")}</span>
          <GlassClassSelect
            label={tr("Class")}
            placeholder={tr("No class accounts")}
            value={courseId ?? ""}
            onValueChange={setSelected}
            options={state.courses.map((course) => ({ value: course.id, label: course.name }))}
          />
        </label>
      </div>
      {!accounts.length && (
        <div className={card}>{tr("Tuition isn’t set up for this class yet.")}</div>
      )}
      {accounts.map((account) => {
        const records = tuitionCoverageRecords(snapshot, account, displayZone);
        const { lastCoveredLesson, coveredThrough } = tuitionCoverageSummary(
          snapshot,
          account,
          displayZone,
          records,
        );
        const funds = unspentAccountFunds(snapshot, account);
        const prices = studentTuitionPrices(
          state,
          account.courseId,
          account.studentId,
          snapshot.now,
        ).filter((price) => price.currency === account.currency);
        return (
          <section key={account.currency} className="mb-5 space-y-5">
            {!!prices.length && (
              <section className={card} aria-label={tr("Your tuition price")}>
                <h2 className="text-sm font-semibold text-slate-700">{tr("Your tuition price")}</h2>
                <div className="mt-4 grid gap-6 sm:grid-cols-2">
                  {prices.map((price) => (
                    <div key={price.id}>
                      {!!price.subjects.length && (
                        <p className="mb-3 text-sm text-slate-600">{price.subjects.join(" · ")}</p>
                      )}
                      <TuitionPrice
                        fullPrice={price.fullPrice}
                        studentPrice={price.studentPrice}
                        format={(amount) => money(amount, price.currency, intlLocale)}
                        unit={
                          price.basis === "hour"
                            ? tr("per hour")
                            : price.basis === "month"
                              ? tr("per month")
                              : price.basis === "course"
                                ? tr("per course")
                                : price.basis === "package"
                                  ? tr("per package · {value0} lessons", { value0: price.units })
                                  : tr("per lesson")
                        }
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}
            <div className="grid gap-5 md:grid-cols-3">
              <div className={`${card} portal-next-lesson text-white md:col-span-2`}>
                <WalletCards className="h-5 w-5 text-sky-200" />
                <p className="mt-5 text-xs uppercase tracking-wider text-sky-200">
                  {tr("Covered through")}
                </p>
                <p className="mt-3 font-serif text-4xl">
                  {coveredThrough ? date(intlLocale, coveredThrough) : tr("Not covered yet")}
                </p>
                <p className="mt-3 text-sm text-sky-100">
                  {snapshot.unpricedCourseIds?.includes(courseId ?? "") ||
                  account.status === "not_set"
                    ? tr("Prices aren’t set for all lessons yet.")
                    : lastCoveredLesson
                      ? tr("{value0}{value1} is the last fully covered lesson.", {
                          value0: lastCoveredLesson.subject,
                          value1: lastCoveredLesson.startsAt
                            ? ` · ${time(intlLocale, lastCoveredLesson.startsAt, displayZone)}`
                            : "",
                        })
                      : coveredThrough
                        ? tr("Tuition is fully covered through this date.")
                        : tr("No lessons have been fully covered yet.")}
                </p>
              </div>
              <div className={card}>
                <p className="text-xs text-slate-500">{tr("Account funds")}</p>
                <p className="mt-3 font-serif text-3xl">
                  {money(funds, account.currency, intlLocale)}
                </p>
                <p className="mt-5 text-xs text-slate-500">
                  {tr("Shared across all your courses in this currency.")}
                </p>
              </div>
            </div>
            <TuitionCoverageCalendar
              account={account}
              records={records}
              displayZone={displayZone}
            />
          </section>
        );
      })}
      <ExpandableDataSection
        title={tr("Payment history")}
        description={tr("Payments and corrections across all courses in the same currency.")}
        icon={WalletCards}
        defaultOpen
        total={events.length}
        initialCount={6}
        renderContent={(count) => (
          <div>
            {events.slice(0, count).map((event) => {
              const amount = event.legs.filter(inWallet).reduce((n, l) => n + l.amount, 0);
              return (
                <div
                  data-record-reveal
                  key={event.id}
                  className="flex flex-wrap justify-between gap-3 border-b border-slate-100 py-4 last:border-0"
                >
                  <div>
                    <p className="text-sm">
                      {tr(eventKindLabels[event.kind] ?? event.kind)} ·{" "}
                      {tr(eventStatusLabels[event.status] ?? event.status)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{date(intlLocale, event.date)}</p>
                  </div>
                  <p className="text-sm font-medium">{money(amount, event.currency, intlLocale)}</p>
                </div>
              );
            })}
            {!events.length && (
              <p className="py-4 text-sm text-slate-500">{tr("No payment activity yet.")}</p>
            )}
          </div>
        )}
      />
    </>
  );
}
export function CourseEarnings({
  snapshot,
  role = "teacher",
}: {
  snapshot: CoursePortalSnapshot;
  role?: "teacher" | "admin";
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const { location } = usePortalLocation();
  const [selected, setSelected] = useState(
    () =>
      snapshot.state.courses.find(
        (c) => c.id === location.cohort || snapshot.identities[c.id] === location.cohort,
      )?.id ?? "",
  );
  useEffect(() => {
    if (!location.cohort) return;
    const match = snapshot.state.courses.find(
      (c) => c.id === location.cohort || snapshot.identities[c.id] === location.cohort,
    );
    if (match) setSelected(match.id);
  }, [location.cohort, snapshot.state.courses, snapshot.identities]);
  const { state } = snapshot;
  const earnings = state.earnings
    .filter((e) => !selected || e.courseId === selected)
    .sort((a, b) =>
      (state.sessions.find((l) => l.id === b.sessionId)?.startsAt ?? "").localeCompare(
        state.sessions.find((l) => l.id === a.sessionId)?.startsAt ?? "",
      ),
    );
  const currencies = [...new Set(earnings.map((e) => e.currency))];
  return (
    <>
      <div
        className={
          glass
            ? "student-page-heading"
            : "mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
        }
      >
        <div className="portal-page-heading">
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            {role === "admin" ? tr("School") : tr("Your teaching")}
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl">{tr("Payments & earnings")}</h1>
        </div>
        <label className={glass ? "student-heading-class" : "block w-full max-w-sm text-sm"}>
          <span>{tr("Cohort")}</span>
          <GlassClassSelect
            label={tr("Cohort")}
            value={selected}
            onValueChange={setSelected}
            options={[
              { value: "", label: tr("All cohorts") },
              ...state.courses.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        </label>
      </div>
      <div className="mb-5 grid gap-5 md:grid-cols-2">
        {currencies.map((currency) => {
          const rows = earnings.filter((e) => e.currency === currency);
          const earned = rows.filter((e) => {
            const l = state.sessions.find((l) => l.id === e.sessionId);
            return (
              e.committed ||
              l?.status === "delivered" ||
              Boolean(l && Date.parse(l.startsAt) + l.minutes * 60000 <= Date.now())
            );
          });
          const outstanding = earned.reduce(
            (n, e) => n + Math.max(0, e.amount + e.adjustment - e.paid + (e.recovered ?? 0)),
            0,
          );
          const paid = rows.reduce((n, e) => n + e.paid - (e.recovered ?? 0), 0);
          return (
            <div key={currency} className={card}>
              <p className="text-xs text-slate-500">
                {tr("Awaiting payment ·")} {currency}
              </p>
              <p className="mt-3 font-serif text-3xl">{money(outstanding, currency, intlLocale)}</p>
              <p className="mt-4 text-sm text-slate-500">
                {tr("Paid:")} {money(paid, currency, intlLocale)}
              </p>
            </div>
          );
        })}
      </div>
      <ExpandableDataSection
        title={tr("Lesson earnings")}
        description={tr("Includes adjustments. Upcoming lessons are estimates until completed.")}
        total={earnings.length}
        initialCount={10}
        renderContent={(count) => (
          <div>
            {earnings.slice(0, count).map((e) => {
              const lesson = state.sessions.find((l) => l.id === e.sessionId),
                cohort = state.courses.find((c) => c.id === e.courseId);
              return (
                <div
                  data-record-reveal
                  key={e.id}
                  className="flex flex-wrap justify-between gap-3 border-b border-slate-100 py-4 last:border-0"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {cohort?.name} ·{" "}
                      {cohort?.subjects.find((s) => s.id === lesson?.subjectId)?.name ??
                        tr("Lesson")}
                    </p>
                    {role === "admin" && (
                      <p className="mt-1 text-xs text-slate-500">
                        {snapshot.people?.find((person) => person.id === e.teacherId)?.name ??
                          tr("Teacher")}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-slate-500">
                      {lesson
                        ? new Date(lesson.startsAt).toLocaleString(intlLocale, {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZoneName: "short",
                          })
                        : ""}{" "}
                      · {lesson?.actualMinutes ?? lesson?.minutes} {tr("min ·")}{" "}
                      {lesson?.status
                        ? tr(sessionStatusLabels[lesson.status] ?? lesson.status)
                        : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">
                      {money(e.amount + e.adjustment, e.currency, intlLocale)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {tr("Paid")} {money(e.paid - (e.recovered ?? 0), e.currency, intlLocale)}
                      {e.approved ? tr(" · Approved") : ""}
                    </p>
                  </div>
                </div>
              );
            })}
            {!earnings.length && (
              <p className="py-4 text-sm text-slate-500">{tr("No earnings recorded yet.")}</p>
            )}
          </div>
        )}
      />
    </>
  );
}

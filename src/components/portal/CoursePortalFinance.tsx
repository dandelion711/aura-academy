import { usePortalLocation } from "@/hooks/use-portal-location";
import { useState } from "react";
import { WalletCards } from "lucide-react";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import { formatCourseMoney as money } from "@/lib/course-platform/portal-adapter";
import { ExpandableDataSection } from "./ExpandableDataSection";

const card = "portal-card rounded-[26px] p-5 sm:p-6";
const date = (value: string) =>
  new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function CourseBilling({ snapshot }: { snapshot: CoursePortalSnapshot }) {
  const { location } = usePortalLocation();
  const [selected, setSelected] = useState(
    () =>
      snapshot.state.courses.find(
        (c) => c.id === location.cohort || snapshot.identities[c.id] === location.cohort,
      )?.id ?? "",
  );
  const { state, balances } = snapshot;
  const courseId = state.courses.some((c) => c.id === selected) ? selected : state.courses[0]?.id;
  const accounts = balances.filter((a) => a.courseId === courseId);
  const events = state.events
    .filter((e) => e.legs.some((l) => l.courseId === courseId))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
          Your account
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl">Billing & payments</h1>
        <p className="mt-2 text-sm text-slate-500">
          Your tuition, covered purchases, and payment history by cohort.
        </p>
      </div>
      <label className="mb-5 block max-w-sm text-sm">
        Cohort
        <select
          className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3"
          value={courseId ?? ""}
          onChange={(e) => setSelected(e.target.value)}
        >
          {!state.courses.length && <option value="">No cohort accounts</option>}
          {state.courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {!accounts.length && (
        <div className={card}>Billing terms have not been configured for this cohort.</div>
      )}
      {accounts.map((account) => (
        <section key={account.currency} className="mb-5 space-y-5">
          <div className="grid gap-5 md:grid-cols-3">
            <div className={`${card} !bg-[#183d5b] text-white md:col-span-2`}>
              <WalletCards className="h-5 w-5 text-sky-200" />
              <p className="mt-5 text-xs uppercase tracking-wider text-sky-200">
                Due now · {account.currency}
              </p>
              <p className="mt-3 font-serif text-4xl">{money(account.dueNow, account.currency)}</p>
              <p className="mt-3 text-sm text-slate-300">
                {snapshot.unpricedCourseIds?.includes(courseId ?? "") ||
                account.status === "not_set"
                  ? "Some tuition is not priced yet."
                  : account.status === "overdue"
                    ? "A payment is overdue."
                    : "Your account is up to date."}
              </p>
            </div>
            <div className={card}>
              <p className="text-xs text-slate-500">Available credit</p>
              <p className="mt-3 font-serif text-3xl">{money(account.credit, account.currency)}</p>
              <p className="mt-5 text-xs text-slate-500">
                Credit stays in this cohort and currency.
              </p>
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            {[
              ["Net funding", account.received],
              ["Allocated to tuition", account.allocated],
              ["Remaining tuition", account.outstanding],
            ].map(([label, amount]) => (
              <div key={label} className={card}>
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-2 text-xl">{money(Number(amount), account.currency)}</p>
              </div>
            ))}
          </div>
          <ExpandableDataSection
            title="Tuition coverage"
            description="Coverage follows each purchase, including packages and monthly tuition."
            total={account.coverage.length}
            initialCount={6}
            renderContent={(count) => (
              <div>
                {account.coverage.slice(0, count).map((coverage) => {
                  const obligation = state.obligations.find((o) => o.id === coverage.id);
                  const sessions = state.sessions.filter((l) =>
                    obligation?.sessionIds.includes(l.id),
                  );
                  return (
                    <div
                      key={coverage.id}
                      className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-4 last:border-0"
                    >
                      <div>
                        <p className="text-sm font-medium capitalize">
                          {obligation?.basis ?? "lesson"} tuition ·{" "}
                          {obligation ? date(obligation.date) : ""}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {obligation?.billingPeriod
                            ? `Period: ${date(obligation.billingPeriod.from)} – ${obligation.billingPeriod.until ? date(new Date(Date.parse(obligation.billingPeriod.until) - 86400000).toISOString()) : "ongoing"}`
                            : `${sessions.length} linked lesson${sessions.length === 1 ? "" : "s"}`}
                          {obligation && ` · Due ${date(obligation.due)}`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm">
                          {money(coverage.paid, account.currency)} /{" "}
                          {money(coverage.amount, account.currency)}
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-full px-2 py-1 text-[10px] ${coverage.remaining === 0 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                        >
                          {coverage.remaining === 0
                            ? "Covered"
                            : `${money(coverage.remaining, account.currency)} remaining`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          />
        </section>
      ))}
      <ExpandableDataSection
        title="Payment history"
        description="Payments, refunds, reversals, and transfers for this cohort."
        total={events.length}
        initialCount={6}
        renderContent={(count) => (
          <div>
            {events.slice(0, count).map((event) => {
              const amount = event.legs
                .filter((l) => l.courseId === courseId)
                .reduce((n, l) => n + l.amount, 0);
              return (
                <div
                  key={event.id}
                  className="flex flex-wrap justify-between gap-3 border-b border-slate-100 py-4 last:border-0"
                >
                  <div>
                    <p className="text-sm capitalize">
                      {event.kind} · {event.status}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{date(event.date)}</p>
                  </div>
                  <p className="text-sm font-medium">{money(amount, event.currency)}</p>
                </div>
              );
            })}
            {!events.length && (
              <p className="py-4 text-sm text-slate-500">No payment activity yet.</p>
            )}
          </div>
        )}
      />
    </>
  );
}
export function CourseEarnings({ snapshot }: { snapshot: CoursePortalSnapshot }) {
  const { location } = usePortalLocation();
  const [selected, setSelected] = useState(
    () =>
      snapshot.state.courses.find(
        (c) => c.id === location.cohort || snapshot.identities[c.id] === location.cohort,
      )?.id ?? "",
  );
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
      <div className="mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
          Your teaching
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl">Payments & earnings</h1>
        <p className="mt-2 text-sm text-slate-500">
          Lesson earnings, adjustments, and recorded payouts.
        </p>
      </div>
      <label className="mb-5 block max-w-sm text-sm">
        Cohort
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3"
        >
          <option value="">All cohorts</option>
          {state.courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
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
              <p className="text-xs text-slate-500">Awaiting payment · {currency}</p>
              <p className="mt-3 font-serif text-3xl">{money(outstanding, currency)}</p>
              <p className="mt-4 text-sm text-slate-500">Paid: {money(paid, currency)}</p>
            </div>
          );
        })}
      </div>
      <ExpandableDataSection
        title="Lesson earnings"
        description="Amounts include adjustments. Scheduled amounts are estimates until committed."
        total={earnings.length}
        initialCount={10}
        renderContent={(count) => (
          <div>
            {earnings.slice(0, count).map((e) => {
              const lesson = state.sessions.find((l) => l.id === e.sessionId),
                cohort = state.courses.find((c) => c.id === e.courseId);
              return (
                <div
                  key={e.id}
                  className="flex flex-wrap justify-between gap-3 border-b border-slate-100 py-4 last:border-0"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {cohort?.name} ·{" "}
                      {cohort?.subjects.find((s) => s.id === lesson?.subjectId)?.name ?? "Lesson"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {lesson
                        ? new Date(lesson.startsAt).toLocaleString("en-GB", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZoneName: "short",
                          })
                        : ""}{" "}
                      · {lesson?.actualMinutes ?? lesson?.minutes} min · {lesson?.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">
                      {money(e.amount + e.adjustment, e.currency)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Paid {money(e.paid - (e.recovered ?? 0), e.currency)}
                      {e.approved ? " · Approved" : ""}
                    </p>
                  </div>
                </div>
              );
            })}
            {!earnings.length && (
              <p className="py-4 text-sm text-slate-500">No earnings recorded yet.</p>
            )}
          </div>
        )}
      />
    </>
  );
}

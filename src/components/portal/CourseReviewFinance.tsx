import { usePortalI18n } from "@/i18n/PortalI18n";
import type { Review, CoursePortalSnapshot } from "@/lib/course-platform/api";
import { accountReviewFields, reviewAccountChanges } from "@/lib/course-platform/review-impact";
import { currencyDigits, formatCurrencyAmount } from "@/lib/course-platform/currencies";
import { formatDisplayDate } from "@/lib/date-time";
import { useStudentGlass } from "./StudentPortalShared";

/** Render only the financial information supplied by the authorized review. */
export function CourseReviewFinance({
  review,
  snapshot,
}: {
  review: Review;
  snapshot?: CoursePortalSnapshot | null;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const changes = reviewAccountChanges(review.before, review.after);
  const money = (amount: number, currency: string) =>
    formatCurrencyAmount(amount / 10 ** currencyDigits(currency), currency, intlLocale);
  const name = (id: string, fallback: string) =>
    snapshot?.people?.find((person) => person.id === id)?.name ?? tr(fallback);
  const previousEarnings = new Map(review.teacherBefore.map((earning) => [earning.id, earning]));
  const nextEarnings = new Map(review.teacherAfter.map((earning) => [earning.id, earning]));
  const earnings = [...new Set([...previousEarnings.keys(), ...nextEarnings.keys()])].flatMap(
    (id) => {
      const before = previousEarnings.get(id),
        after = nextEarnings.get(id);
      return before?.amount !== after?.amount ||
        before?.adjustment !== after?.adjustment ||
        before?.currency !== after?.currency
        ? [{ id, before, after, earning: after ?? before! }]
        : [];
    },
  );
  return (
    <div
      className={
        glass
          ? "space-y-4 rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3 text-sm"
          : "space-y-4 rounded-xl border border-slate-200 p-3 text-sm"
      }
    >
      <section aria-label={tr("Student charges and balances")}>
        <h3 className="font-semibold">{tr("Student charges and balances")}</h3>
        <p className={`mt-1 text-xs ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}>
          {tr("Before → after")}
        </p>
        {changes.length ? (
          changes.map(({ id, account, before, after, fields }) => (
            <div
              key={id}
              className={
                glass
                  ? "mt-3 rounded-lg border border-[var(--lg-separator)] bg-[var(--lg-surface)] p-3"
                  : "mt-3 rounded-lg bg-slate-50 p-3"
              }
            >
              <p className="font-medium">
                {name(account.studentId, "Student")} ·{" "}
                {snapshot?.state.courses.find((course) => course.id === account.courseId)?.name ??
                  tr("Cohort")}{" "}
                · {account.currency}
              </p>
              <dl className="mt-2 space-y-1">
                {accountReviewFields
                  .filter((field) => fields.some((changed) => changed.key === field.key))
                  .map((field) => {
                    const display = (value: number | string | null) =>
                      typeof value === "number"
                        ? money(value, account.currency)
                        : value
                          ? formatDisplayDate(value, intlLocale)
                          : tr("None");
                    return (
                      <div key={field.key} className="flex flex-wrap justify-between gap-2">
                        <dt>{tr(field.label)}</dt>
                        <dd className="tabular-nums">
                          {display(field.value(before))} → {display(field.value(after))}
                        </dd>
                      </div>
                    );
                  })}
              </dl>
            </div>
          ))
        ) : (
          <p className={`mt-2 ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}>
            {tr("No changes to student charges or balances.")}
          </p>
        )}
      </section>
      <section aria-label={tr("Teacher earnings")}>
        <h3 className="font-semibold">{tr("Teacher earnings")}</h3>
        {earnings.length ? (
          earnings.map(({ id, before, after, earning }) => (
            <p key={id} className="mt-2 flex flex-wrap justify-between gap-2">
              <span>{name(earning.teacherId, "Teacher")}</span>
              <span className="tabular-nums">
                {before ? money(before.amount + before.adjustment, before.currency) : tr("None")} →{" "}
                {after ? money(after.amount + after.adjustment, after.currency) : tr("None")}
              </span>
            </p>
          ))
        ) : (
          <p className={`mt-2 ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}>
            {tr("No changes to teacher earnings.")}
          </p>
        )}
      </section>
    </div>
  );
}

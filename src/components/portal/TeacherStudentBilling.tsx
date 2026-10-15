import { usePortalI18n } from "@/i18n/PortalI18n";
import { formatDisplayDate } from "@/lib/date-time";
import { currencyDigits, formatCurrencyAmount } from "@/lib/course-platform/currencies";
import type { TeacherStudentBilling as BillingSummary } from "@/lib/course-platform/teacher-billing";

export function TeacherStudentBilling({ accounts }: { accounts: BillingSummary[] | undefined }) {
  const { tr, intlLocale } = usePortalI18n();
  const money = (amount: number, currency: string) =>
    formatCurrencyAmount(amount / 10 ** currencyDigits(currency), currency, intlLocale);
  if (!accounts?.length)
    return (
      <p className="mt-3 text-sm text-slate-600">
        {accounts ? tr("No billing activity yet.") : tr("Billing information is unavailable.")}
      </p>
    );
  return (
    <div className="mt-3 space-y-3">
      {accounts.map((account) => (
        <div key={account.currency} className="rounded-xl bg-slate-50 p-4">
          <p className="mb-3 text-xs font-semibold text-slate-700">{account.currency}</p>
          <dl
            aria-label={tr("Student billing · {currency}", { currency: account.currency })}
            className="grid grid-cols-1 gap-x-5 gap-y-3 min-[380px]:grid-cols-2 lg:grid-cols-4"
          >
            <div className="min-w-0">
              <dt className="text-xs text-slate-600">{tr("Due now")}</dt>
              <dd
                className={`mt-1 break-words text-sm font-semibold tabular-nums ${account.dueNow > 0 ? "text-amber-900" : "text-slate-900"}`}
              >
                {money(account.dueNow, account.currency)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-slate-600">{tr("Current balance")}</dt>
              <dd className="mt-1 break-words text-sm font-semibold tabular-nums text-slate-900">
                {money(account.currentBalance, account.currency)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-slate-600">{tr("Unpaid tuition")}</dt>
              <dd className="mt-1 break-words text-sm font-semibold tabular-nums text-slate-900">
                {money(account.outstanding, account.currency)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-slate-600">{tr("Paid through")}</dt>
              <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                {account.paidThrough
                  ? formatDisplayDate(account.paidThrough, intlLocale)
                  : tr("No covered tuition")}
              </dd>
            </div>
          </dl>
        </div>
      ))}
    </div>
  );
}

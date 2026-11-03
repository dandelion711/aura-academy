import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { converted, type AnalyticsReport, type Rate } from "@/lib/analytics/report";
import { currencyDigits } from "@/lib/course-platform/currencies";
export default function CashflowChart({
  daily,
  currency,
  combine,
  rates,
  locale,
}: {
  daily: AnalyticsReport["daily"];
  currency: string;
  combine: boolean;
  rates: Rate[];
  locale: string;
}) {
  const points = useMemo(() => {
    const buckets = new Map<string, { date: string; received: number; paid: number }>();
    const step = daily.length > 62 ? 7 : 1;
    daily.forEach((item, i) => {
      const date = daily[Math.floor(i / step) * step].date;
      const row = buckets.get(date) ?? { date, received: 0, paid: 0 };
      row.received += combine
        ? (converted(item.cash, currency, rates) ?? 0)
        : (item.cash[currency] ?? 0) / 10 ** currencyDigits(currency);
      row.paid += combine
        ? (converted(item.payouts, currency, rates) ?? 0)
        : (item.payouts[currency] ?? 0) / 10 ** currencyDigits(currency);
      buckets.set(date, row);
    });
    return [...buckets.values()];
  }, [daily, currency, combine, rates]);
  const money = (n: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: currencyDigits(currency),
    }).format(n);
  const day = (value: string) =>
    new Date(`${value}T12:00:00Z`).toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  return (
    <>
      <div
        className="analytics-chart"
        role="figure"
        aria-label={`Student payments and teacher payments in ${currency}. ${daily.length > 62 ? "Weekly" : "Daily"} totals. A data table follows.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={points}
            accessibilityLayer
            margin={{ top: 12, right: 8, left: 8, bottom: 0 }}
            barGap={2}
          >
            <CartesianGrid vertical={false} stroke="var(--analytics-line)" />
            <XAxis
              dataKey="date"
              tickFormatter={day}
              minTickGap={42}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--analytics-muted)", fontSize: 12 }}
            />
            <YAxis
              width={58}
              tickFormatter={(n) =>
                new Intl.NumberFormat(locale, {
                  notation: "compact",
                  maximumFractionDigits: 1,
                }).format(n)
              }
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--analytics-muted)", fontSize: 12 }}
            />
            <Tooltip
              labelFormatter={(value) => day(String(value))}
              formatter={(value: number, name: string) => [money(value), name]}
              contentStyle={{
                background: "var(--analytics-solid)",
                border: "1px solid var(--analytics-line)",
                borderRadius: 14,
                color: "var(--analytics-ink)",
              }}
              cursor={{ fill: "var(--analytics-hover)" }}
            />
            <Bar
              dataKey="received"
              name="Student payments"
              fill="var(--analytics-blue)"
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
              maxBarSize={18}
            />
            <Bar
              dataKey="paid"
              name="Teacher payments"
              fill="var(--analytics-green)"
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
              maxBarSize={18}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="analytics-chart-data">
        <summary>View chart data</summary>
        <div className="analytics-table-scroll">
          <table>
            <caption>
              {daily.length > 62 ? "Week starting" : "Date"} · {currency}
            </caption>
            <thead>
              <tr>
                <th>Date</th>
                <th>Student payments</th>
                <th>Teacher payments</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.date}>
                  <td>{day(p.date)}</td>
                  <td>{money(p.received)}</td>
                  <td>{money(p.paid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

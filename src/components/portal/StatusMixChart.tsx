import { Cell, Pie, PieChart } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

export type StatusMixItem = {
  status: string;
  label: string;
  color: string;
  count: number;
};

export function StatusMixChart({
  items,
  totalLabel,
  ariaLabel,
  emptyMessage,
}: {
  items: StatusMixItem[];
  totalLabel: string;
  ariaLabel: string;
  emptyMessage?: string;
}) {
  const chartData = items.filter((item) => item.count > 0);
  const total = items.reduce((sum, item) => sum + item.count, 0);
  return (
    <>
      <div className="relative isolate mx-auto mt-4 max-w-52">
        {chartData.length ? (
          <ChartContainer
            config={Object.fromEntries(
              items.map((item) => [item.status, { label: item.label, color: item.color }]),
            )}
            className="relative z-10 mx-auto aspect-square h-52 w-full"
            role="img"
            aria-label={ariaLabel}
          >
            <PieChart>
              <ChartTooltip
                cursor={false}
                wrapperStyle={{ zIndex: 30 }}
                content={
                  <ChartTooltipContent hideLabel nameKey="status" className="!bg-white shadow-xl" />
                }
              />
              <Pie
                data={chartData}
                dataKey="count"
                nameKey="status"
                innerRadius={52}
                outerRadius={78}
                paddingAngle={3}
                strokeWidth={0}
              >
                {chartData.map((item) => (
                  <Cell key={item.status} fill={item.color} className="outline-none" />
                ))}
              </Pie>
            </PieChart>
          </ChartContainer>
        ) : (
          <div role="img" aria-label={ariaLabel} className="flex h-52 items-center justify-center">
            <div className="h-[156px] w-[156px] rounded-full border-[26px] border-slate-200/60" />
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center"
        >
          <span className="font-serif text-3xl text-slate-900">{total}</span>
          <span className="text-[10px] uppercase tracking-wider text-slate-400">{totalLabel}</span>
        </div>
      </div>
      {!total && emptyMessage && (
        <p className="mt-1 text-center text-xs text-slate-400">{emptyMessage}</p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        {items.map((item) => (
          <div key={item.status} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-2 text-slate-500">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
            <span className="font-semibold tabular-nums text-slate-800">{item.count}</span>
          </div>
        ))}
      </div>
    </>
  );
}

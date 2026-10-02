import { Cell, Pie, PieChart } from "recharts";
import { memo, useCallback, useEffect, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

export type StatusMixItem = {
  status: string;
  label: string;
  color: string;
  count: number;
};

type StatusMixProps = {
  items: StatusMixItem[];
  totalLabel: string;
  ariaLabel: string;
  emptyMessage?: string;
};

function sameItems(a: StatusMixItem[], b: StatusMixItem[]) {
  return (
    a.length === b.length &&
    a.every((item, index) => {
      const other = b[index];
      return (
        item.status === other.status &&
        item.count === other.count &&
        item.color === other.color &&
        item.label === other.label
      );
    })
  );
}

// Recharts interprets fresh child props as a new animation, even for identical values.
const StatusMixPlot = memo(function StatusMixPlot({
  items,
  reduced,
  onStart,
  onEnd,
}: {
  items: StatusMixItem[];
  reduced: boolean;
  onStart: () => void;
  onEnd: () => void;
}) {
  const chartData = items.filter((item) => item.count > 0);
  return (
    <ChartContainer
      config={Object.fromEntries(
        items.map((item) => [item.status, { label: item.label, color: item.color }]),
      )}
      className="relative z-10 mx-auto aspect-square h-52 w-full"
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
          isAnimationActive={!reduced}
          onAnimationStart={onStart}
          onAnimationEnd={onEnd}
        >
          {chartData.map((item) => (
            <Cell key={item.status} fill={item.color} className="outline-none" />
          ))}
        </Pie>
      </PieChart>
    </ChartContainer>
  );
});

export const StatusMixChart = memo(
  function StatusMixChart({ items, totalLabel, ariaLabel, emptyMessage }: StatusMixProps) {
    const reduced = useReducedMotion();
    const [display, setDisplay] = useState(() => ({
      items,
      animating: !reduced && items.some((item) => item.count > 0),
    }));
    useEffect(() => {
      // Keep the running geometry intact; apply the newest response after it finishes.
      if (display.animating && !reduced) return;
      if (sameItems(display.items, items)) {
        if (reduced && display.animating) setDisplay({ ...display, animating: false });
        return;
      }
      setDisplay({ items, animating: !reduced && items.some((item) => item.count > 0) });
    }, [items, reduced, display]);
    const onStart = useCallback(
      () => setDisplay((current) => ({ ...current, animating: true })),
      [],
    );
    const onEnd = useCallback(
      () => setDisplay((current) => ({ ...current, animating: false })),
      [],
    );
    const shownItems = display.items;
    const total = shownItems.reduce((sum, item) => sum + item.count, 0);
    return (
      <>
        <div className="relative isolate mx-auto mt-4 max-w-52" role="img" aria-label={ariaLabel}>
          {total > 0 ? (
            <StatusMixPlot items={shownItems} reduced={reduced} onStart={onStart} onEnd={onEnd} />
          ) : (
            <div className="flex h-52 items-center justify-center">
              <div className="h-[156px] w-[156px] rounded-full border-[26px] border-slate-200/60" />
            </div>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center"
          >
            <span className="font-serif text-3xl text-slate-900">{total}</span>
            <span className="text-[10px] uppercase tracking-wider text-slate-400">
              {totalLabel}
            </span>
          </div>
        </div>
        {!total && emptyMessage && (
          <p className="mt-1 text-center text-xs text-slate-400">{emptyMessage}</p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
          {shownItems.map((item) => (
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
  },
  (previous, next) =>
    previous.totalLabel === next.totalLabel &&
    previous.ariaLabel === next.ariaLabel &&
    previous.emptyMessage === next.emptyMessage &&
    sameItems(previous.items, next.items),
);

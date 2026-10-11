import { usePortalI18n } from "@/i18n/PortalI18n";
import { discountFromPrices } from "@/lib/billing";

/** Amounts may be major or minor units, provided both use the supplied formatter. */
export function TuitionPrice({
  fullPrice,
  studentPrice,
  format,
  unit,
}: {
  fullPrice: number;
  studentPrice: number;
  format: (amount: number) => string;
  unit: string;
}) {
  const { tr } = usePortalI18n();
  const savings = Math.max(0, fullPrice - studentPrice);
  const discount = discountFromPrices(fullPrice, studentPrice);
  return (
    <div className="min-w-0" data-testid="tuition-price">
      {savings > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-base text-slate-500">
            <span className="sr-only">{tr("Standard price")} </span>
            <s className="decoration-1">{format(fullPrice)}</s>
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            {discount === 0
              ? tr("Less than 1% discount")
              : tr("{value0}% discount", { value0: discount })}
          </span>
        </div>
      )}
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="sr-only">{tr("Your price")} </span>
        <span className="font-serif text-4xl tabular-nums tracking-tight text-slate-900">
          {format(studentPrice)}
        </span>
        <span className="text-sm text-slate-600">{unit}</span>
      </p>
      {savings > 0 && (
        <p className="mt-3 text-sm text-emerald-800">
          {tr("You save {value0}", { value0: format(savings) })}
        </p>
      )}
    </div>
  );
}

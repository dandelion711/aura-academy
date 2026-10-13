/** RUP has no standard Unicode glyph; its official mark is bundled as a vector. */
export function CurrencyIcon({ code, symbol }: { code: string; symbol: string }) {
  return (
    <span
      aria-hidden="true"
      data-currency-icon={code}
      className="inline-flex h-7 w-9 shrink-0 items-center justify-center text-base font-medium"
    >
      {code === "RUP" ? (
        <span
          className="h-5 w-5 bg-current"
          style={{ mask: "url(/icons/rup.svg) center / contain no-repeat" }}
        />
      ) : (
        <bdi>{symbol}</bdi>
      )}
    </span>
  );
}

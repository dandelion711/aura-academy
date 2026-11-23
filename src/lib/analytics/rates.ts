import { validRange, type Rate } from "./report.ts";
const cache = new Map<string, { at: number; rows: Rate[] }>();
export function validateRates(
  value: unknown,
  base: string,
  quotes: string[],
  now = Date.now(),
): Rate[] {
  if (!Array.isArray(value)) throw new Error("Exchange rates are unavailable.");
  const seen = new Set<string>(),
    today = new Date(now).toISOString().slice(0, 10),
    nextDay = new Date(now + 86400000).toISOString().slice(0, 10);
  const rows: Rate[] = [];
  for (const row of value) {
    const maxDate = base === "RUP" || row?.quote === "RUP" ? nextDay : today;
    if (
      !row ||
      row.base !== base ||
      !quotes.includes(row.quote) ||
      seen.has(row.quote) ||
      typeof row.rate !== "number" ||
      !Number.isFinite(row.rate) ||
      row.rate <= 0 ||
      typeof row.date !== "string" ||
      !validRange(row.date, maxDate) ||
      now - Date.parse(row.date) > 7 * 86400000
    )
      throw new Error("Current exchange rates are unavailable.");
    seen.add(row.quote);
    rows.push({ date: row.date, base, quote: row.quote, rate: row.rate });
  }
  if (quotes.some((quote) => !seen.has(quote)))
    throw new Error("A current rate is missing for one or more currencies.");
  return rows;
}
export async function latestRates(
  base: string,
  currencies: string[],
  signal: AbortSignal,
  refresh = false,
  rupLoader: (signal: AbortSignal) => Promise<Rate> = async (signal) =>
    (await import("./api.ts")).loadRupRate(signal),
): Promise<Rate[]> {
  const quotes = [...new Set(currencies)].filter((c) => c !== base).sort();
  if (!quotes.length) return [];
  if (![base, ...quotes].every((c) => /^[A-Z]{3}$/.test(c)))
    throw new Error("Choose a valid currency.");
  const key = `${base}/${quotes.join(",")}`,
    cached = cache.get(key);
  if (!refresh && cached && Date.now() - cached.at < 15 * 60_000)
    return validateRates(cached.rows, base, quotes);
  const usesRup = base === "RUP" || quotes.includes("RUP");
  const requestBase = base === "RUP" ? "USD" : base;
  const requestQuotes = [
    ...new Set([
      ...quotes.filter((c) => c !== "RUP" && c !== requestBase),
      ...(usesRup && requestBase !== "USD" ? ["USD"] : []),
    ]),
  ].sort();
  const response = requestQuotes.length
    ? await fetch(
        `https://api.frankfurter.dev/v2/rates?base=${requestBase}&quotes=${requestQuotes.join(",")}`,
        {
          signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
          credentials: "omit",
          referrerPolicy: "no-referrer",
        },
      )
    : new Response("[]");
  if (!response.ok) {
    if (response.status === 422) {
      const body = await response.json().catch(() => null);
      const unsupported =
        typeof body?.message === "string"
          ? /^invalid currency: ([A-Z]{3})$/.exec(body.message)?.[1]
          : undefined;
      if (unsupported && [base, ...quotes].includes(unsupported))
        throw new Error(
          `Automatic conversion is unavailable for ${unsupported}: the rate provider does not cover this currency. A combined total needs a rate for every currency.`,
        );
    }
    throw new Error("Exchange rates are unavailable. Try again.");
  }
  const providerRows = validateRates(await response.json(), requestBase, requestQuotes);
  let rows = providerRows.filter((r) => quotes.includes(r.quote));
  if (usesRup) {
    const official = validateRates([await rupLoader(signal)], "USD", ["RUP"])[0];
    if (base === "RUP") {
      rows = quotes.map((quote) => ({
        date: [
          official.date,
          providerRows.find((r) => r.quote === quote)?.date ?? official.date,
        ].sort()[0],
        base,
        quote,
        rate:
          (quote === "USD" ? 1 : providerRows.find((r) => r.quote === quote)!.rate) / official.rate,
      }));
    } else {
      const usd = base === "USD" ? 1 : providerRows.find((r) => r.quote === "USD")!.rate;
      rows.push({
        date: [
          official.date,
          ...providerRows.filter((r) => r.quote === "USD").map((r) => r.date),
        ].sort()[0],
        base,
        quote: "RUP",
        rate: official.rate * usd,
      });
    }
  }
  rows = validateRates(rows, base, quotes);
  if (cache.size > 20) cache.clear();
  cache.set(key, { at: Date.now(), rows });
  return rows;
}

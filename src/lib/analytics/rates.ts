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
    today = new Date(now).toISOString().slice(0, 10);
  const rows: Rate[] = [];
  for (const row of value) {
    if (
      !row ||
      row.base !== base ||
      !quotes.includes(row.quote) ||
      seen.has(row.quote) ||
      typeof row.rate !== "number" ||
      !Number.isFinite(row.rate) ||
      row.rate <= 0 ||
      typeof row.date !== "string" ||
      !validRange(row.date, today) ||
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
): Promise<Rate[]> {
  const quotes = [...new Set(currencies)].filter((c) => c !== base).sort();
  if (!quotes.length) return [];
  if (![base, ...quotes].every((c) => /^[A-Z]{3}$/.test(c)))
    throw new Error("Choose a valid currency.");
  const key = `${base}/${quotes.join(",")}`,
    cached = cache.get(key);
  if (!refresh && cached && Date.now() - cached.at < 15 * 60_000)
    return validateRates(cached.rows, base, quotes);
  const response = await fetch(
    `https://api.frankfurter.dev/v2/rates?base=${base}&quotes=${quotes.join(",")}`,
    {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      credentials: "omit",
      referrerPolicy: "no-referrer",
    },
  );
  if (!response.ok) throw new Error("Exchange rates are unavailable. Try again.");
  const rows = validateRates(await response.json(), base, quotes);
  if (cache.size > 20) cache.clear();
  cache.set(key, { at: Date.now(), rows });
  return rows;
}

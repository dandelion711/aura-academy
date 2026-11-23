import { validRange } from "./report.ts";
export const RUP_SOURCE = "https://www.cbpmr.net/?lang=en";
export function parseRupRate(html: string, now = Date.now()) {
  const section = /Official exchange rate<\/h8>([\s\S]*?)<\/table>/i.exec(html)?.[1] ?? "";
  const dateParts = /(\d{2})\.(\d{2})\.(\d{4})/.exec(section);
  const usd = /<h12>USD<\/h12>\s*<\/td>\s*<td[^>]*>\s*<h12>(\d+(?:\.\d+)?)<\/h12>/i.exec(section);
  const date = dateParts ? `${dateParts[3]}-${dateParts[2]}-${dateParts[1]}` : "";
  const rate = Number(usd?.[1]);
  // CBPMR publishes in UTC+2/+3 and posts next-business-day rates in the afternoon.
  const maxDate = new Date(now + 86400000).toISOString().slice(0, 10);
  if (
    !date ||
    !validRange(date, maxDate) ||
    now - Date.parse(date) > 7 * 86400000 ||
    !Number.isFinite(rate) ||
    rate <= 0
  )
    throw new Error("A current official RUP rate is unavailable.");
  return { date, base: "USD", quote: "RUP", rate };
}
export async function officialRupRate(signal?: AbortSignal) {
  const response = await fetch(RUP_SOURCE, {
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(12000)])
      : AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Official RUP rates are unavailable.");
  return parseRupRate(await response.text());
}

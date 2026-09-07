export type BillingStatus = "current" | "due_soon" | "overdue" | "not_set";

export function schoolDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dubai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function billingStatus(
  paidThrough: string | null | undefined,
  now = new Date(),
): BillingStatus {
  if (!paidThrough || !/^\d{4}-\d{2}-\d{2}$/.test(paidThrough)) return "not_set";
  const coverage = Date.parse(`${paidThrough}T00:00:00Z`);
  if (!Number.isFinite(coverage) || new Date(coverage).toISOString().slice(0, 10) !== paidThrough)
    return "not_set";
  const days = Math.round((coverage - Date.parse(`${schoolDate(now)}T00:00:00Z`)) / 86_400_000);
  return days < 0 ? "overdue" : days <= 7 ? "due_soon" : "current";
}

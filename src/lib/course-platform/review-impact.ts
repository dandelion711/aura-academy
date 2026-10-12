import type { AccountSummary } from "./domain";

// Compare the effects an administrator can act on, rather than generated charge IDs.
// Shared credit can change accounts in other cohorts, so compare the whole preview.
export const accountReviewFields = [
  { key: "outstanding", label: "Outstanding", value: (a?: AccountSummary) => a?.outstanding ?? 0 },
  {
    key: "credit",
    label: "Credit",
    value: (a?: AccountSummary) => a?.sharedCredit ?? a?.credit ?? 0,
  },
  { key: "received", label: "Payments received", value: (a?: AccountSummary) => a?.received ?? 0 },
  {
    key: "charges",
    label: "Student charges",
    value: (a?: AccountSummary) => a?.coverage.reduce((sum, charge) => sum + charge.amount, 0) ?? 0,
  },
  {
    key: "allocated",
    label: "Allocated payments",
    value: (a?: AccountSummary) => a?.allocated ?? 0,
  },
  { key: "funds", label: "Account funds", value: (a?: AccountSummary) => a?.accountFunds ?? 0 },
  { key: "dueNow", label: "Due now", value: (a?: AccountSummary) => a?.dueNow ?? 0 },
  {
    key: "paidThrough",
    label: "Paid through",
    value: (a?: AccountSummary) => a?.paidThrough ?? null,
  },
  {
    key: "nextUnpaid",
    label: "Next unpaid charge",
    value: (a?: AccountSummary) => a?.nextUnpaid ?? null,
  },
] as const;

export function reviewAccountChanges(before: AccountSummary[], after: AccountSummary[]) {
  const key = (a: AccountSummary) => JSON.stringify([a.courseId, a.studentId, a.currency]);
  const previous = new Map(before.map((a) => [key(a), a]));
  const next = new Map(after.map((a) => [key(a), a]));
  return [...new Set([...previous.keys(), ...next.keys()])].flatMap((id) => {
    const before = previous.get(id);
    const after = next.get(id);
    const fields = accountReviewFields.filter(
      (field) => field.value(before) !== field.value(after),
    );
    return fields.length ? [{ id, account: after ?? before!, before, after, fields }] : [];
  });
}

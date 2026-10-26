import { setupMoney } from "./cohort-setup.ts";
import { cohortPaymentCurrency, validDate, type Command, type State } from "./domain.ts";
import { currencyDigits } from "./currencies.ts";

/** Defaults always keep a historical amount paired with its own currency. */
export function latestPaymentDefaults(
  payments: { amount: number; currency: string; date: string }[],
  fallbackCurrency: string,
  currency?: string,
) {
  const selectedCurrency = currency?.trim().toUpperCase();
  // Later entries win same-day ties, matching the ledger's append order.
  const latest = payments.reduce<(typeof payments)[number] | undefined>((last, payment) => {
    if (payment.amount <= 0 || !Number.isFinite(payment.amount)) return last;
    if (selectedCurrency && payment.currency.trim().toUpperCase() !== selectedCurrency) return last;
    return !last || payment.date >= last.date ? payment : last;
  }, undefined);
  return {
    amount: latest ? String(latest.amount) : "",
    currency: selectedCurrency || latest?.currency.trim().toUpperCase() || fallbackCurrency,
  };
}

export function paymentDefaults(
  state: State,
  courseId: string,
  today: string,
  studentId: string,
  currency?: string,
) {
  const payments = state.events
    .filter(
      (event) => event.kind === "receipt" && event.status === "settled" && event.date <= today,
    )
    .flatMap((event) => {
      const legs = event.legs.filter(
        (leg) => leg.courseId === courseId && leg.studentId === studentId,
      );
      if (!studentId || !legs.length) return [];
      return [
        {
          date: event.date,
          currency: event.currency,
          amount:
            legs.reduce((total, leg) => total + leg.amount, 0) /
            10 ** currencyDigits(event.currency),
        },
      ];
    });
  return latestPaymentDefaults(payments, cohortPaymentCurrency(state, courseId, today), currency);
}

/** Repeat shared receipts using their total, rather than an individual allocation. */
export function sharedPaymentDefaults(
  state: State,
  courseId: string,
  today: string,
  currency?: string,
) {
  return latestPaymentDefaults(
    state.events
      .filter(
        (event) =>
          event.kind === "receipt" &&
          event.status === "settled" &&
          event.date <= today &&
          event.legs.length > 1 &&
          event.legs.some((leg) => leg.courseId === courseId),
      )
      .map((event) => ({
        date: event.date,
        currency: event.currency,
        amount: event.amount / 10 ** currencyDigits(event.currency),
      })),
    cohortPaymentCurrency(state, courseId, today),
    currency,
  );
}

export type PaymentInput = {
  studentId: string;
  amount: string;
  currency: string;
  date: string;
  reference: string;
};

/** One receipt contract for admin and teacher payment entry. */
export function paymentCommand(
  id: string,
  course: { id: string; name: string },
  values: PaymentInput,
  today: string,
): Command {
  if (!values.studentId) throw new Error("Choose a student");
  const currency = values.currency.trim().toUpperCase();
  const amount = setupMoney(values.amount, currency);
  if (amount <= 0 || !validDate(values.date) || values.date > today)
    throw new Error("Enter a positive receipt dated today or earlier");
  const reference = values.reference.trim();
  if (!reference) throw new Error("Enter a payment reference or note");
  return {
    id,
    courseId: course.id,
    type: "receipt.record",
    reason: `receipt.record: ${course.name}`,
    data: {
      studentId: values.studentId,
      amount,
      currency,
      date: values.date,
      reference,
      payer: values.studentId,
      status: "settled",
    },
  };
}

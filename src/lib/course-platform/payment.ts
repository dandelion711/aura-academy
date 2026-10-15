import { setupMoney } from "./cohort-setup.ts";
import { validDate, type Command } from "./domain.ts";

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

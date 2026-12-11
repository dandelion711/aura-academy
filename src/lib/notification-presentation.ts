import { translatePortal } from "../i18n/portal-messages.ts";
import { formatPortalCount } from "../i18n/portal-counts.ts";
import type { Locale } from "../i18n/locales.ts";
import { currencyDigits, formatCurrencyAmount } from "./course-platform/currencies.ts";

type NotificationTarget = {
  cohort?: string;
  evaluation?: string;
  exam?: string;
  course_name?: string;
  view?: string;
  report?: string;
  lesson?: string;
  announcement?: string;
  author_name?: string;
  paid_through?: string;
  due_date?: string;
  payment_state?: string;
  amount?: number;
  currency?: string;
  lesson_starts_at?: string;
  new_lesson_starts_at?: string;
  lesson_subject?: string;
  homework_status?: string;
  month?: string;
  subject_count?: number;
  withdrawn?: boolean;
  is_update?: boolean;
  schedule_action?: string;
  unmarked_count?: number;
  digest_date?: string;
  earning_action?: string;
};

type NotificationTitleInput = {
  kind: string;
  title: string;
  target: NotificationTarget;
};

type NotificationBodyInput = {
  kind: string;
  body: string;
  target: NotificationTarget;
};

function languageForLocale(locale: string): Locale {
  return locale.startsWith("zh") ? "zh" : locale.startsWith("ru") ? "ru" : "en";
}

function isIsoInstant(value?: string): value is string {
  return Boolean(value && /(Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value)));
}

function isCalendarDate(value?: string): value is string {
  return Boolean(
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`)),
  );
}

function isYearMonth(value?: string): value is string {
  return Boolean(
    value &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(value) &&
    Number.isFinite(Date.parse(`${value}-15T12:00:00Z`)),
  );
}

function formatInstant(value: string, locale: string, timeZone?: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

function formatCalendarDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00Z`));
}

function formatMonth(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value}-15T12:00:00Z`));
}

function hasValidMoney(amount?: number, currency?: string): boolean {
  return (
    typeof amount === "number" &&
    Number.isFinite(amount) &&
    typeof currency === "string" &&
    /^[A-Za-z]{3}$/.test(currency.trim())
  );
}

function formatMinorMoney(amount: number, currency: string, locale: string) {
  const code = currency.trim().toUpperCase();
  try {
    const digits = currencyDigits(code);
    return formatCurrencyAmount(amount / 10 ** digits, code, locale);
  } catch {
    return `${new Intl.NumberFormat(locale).format(amount)} ${code}`;
  }
}

export function notificationTitle(item: NotificationTitleInput, locale: string): string {
  const language = languageForLocale(locale);
  const { target } = item;

  switch (item.kind) {
    case "announcement":
      return item.title;

    case "monthly_report": {
      if (target.withdrawn) return translatePortal(language, "Monthly report withdrawn");
      if (target.is_update) return translatePortal(language, "Monthly report updated");
      if (
        isYearMonth(target.month) ||
        target.course_name ||
        typeof target.subject_count === "number" ||
        target.is_update === false
      ) {
        return translatePortal(language, "Monthly report published");
      }
      return item.title;
    }

    case "homework": {
      if (target.homework_status === "incomplete")
        return translatePortal(language, "Homework marked incomplete");
      if (target.homework_status === "poor")
        return translatePortal(language, "Homework needs improvement");
      if (target.homework_status === "not_assigned")
        return translatePortal(language, "No homework assigned");
      return item.title;
    }

    case "payment": {
      const state =
        target.payment_state ??
        (isCalendarDate(target.paid_through) ? "coverage_ending" : undefined);
      if (state === "coverage_ending")
        return translatePortal(language, "Tuition coverage ending soon");
      if (state === "due_soon") return translatePortal(language, "Tuition payment due soon");
      if (state === "overdue") return translatePortal(language, "Tuition payment overdue");
      if (state === "received") return translatePortal(language, "Payment received");
      if (state === "refunded") return translatePortal(language, "Payment refunded");
      return item.title;
    }

    case "teacher_evaluation":
      return translatePortal(language, item.title);

    case "exam": {
      if (target.exam === "midterm")
        return translatePortal(language, "Midterm exam result published");
      if (target.exam === "final") return translatePortal(language, "Final exam result published");
      if (target.course_name) return translatePortal(language, "Exam result published");
      return item.title;
    }

    case "certificate":
      return target.course_name ? translatePortal(language, "Certificate issued") : item.title;

    case "schedule": {
      if (target.schedule_action === "cancelled")
        return translatePortal(language, "Lesson cancelled");
      if (target.schedule_action === "rescheduled")
        return translatePortal(language, "Lesson rescheduled");
      if (target.schedule_action === "assigned")
        return translatePortal(language, "Assigned to cohort");
      return item.title;
    }

    case "attendance":
      return typeof target.unmarked_count === "number" || isCalendarDate(target.digest_date)
        ? translatePortal(language, "Unmarked attendance")
        : item.title;

    case "earnings": {
      if (target.earning_action === "approved")
        return translatePortal(language, "Earnings approved");
      if (target.earning_action === "paid") return translatePortal(language, "Earnings paid");
      return item.title;
    }

    default:
      return item.title;
  }
}

/** Dates and structured amounts embedded by the server cannot be localized. Format them here. */
export function notificationBody(
  item: NotificationBodyInput,
  locale: string,
  timeZone?: string,
): string {
  const language = languageForLocale(locale);
  const { target } = item;

  switch (item.kind) {
    case "announcement":
      return item.body;

    case "monthly_report": {
      const course = target.course_name ?? translatePortal(language, "Course");
      const monthLabel = isYearMonth(target.month) ? formatMonth(target.month, locale) : null;
      if (target.withdrawn) {
        return monthLabel
          ? translatePortal(
              language,
              "{course} · {month}. Scores were removed from this version; earlier versions remain in history.",
              { course, month: monthLabel },
            )
          : translatePortal(
              language,
              "{course}. Scores were removed from this version; earlier versions remain in history.",
              { course },
            );
      }
      if (!monthLabel) return item.body;
      if (typeof target.subject_count === "number" && target.subject_count > 0) {
        const subjects = formatPortalCount(language, "subjects", target.subject_count);
        return translatePortal(
          language,
          target.is_update
            ? "{course} · {month} ({subjects}). Updated scores and feedback are ready."
            : "{course} · {month} ({subjects}). Your monthly scores and feedback are ready.",
          { course, month: monthLabel, subjects },
        );
      }
      return translatePortal(
        language,
        target.is_update
          ? "{course} · {month}. Updated scores and feedback are ready."
          : "{course} · {month}. Your monthly scores and feedback are ready.",
        { course, month: monthLabel },
      );
    }

    case "homework": {
      const instant = target.lesson_starts_at;
      if (!isIsoInstant(instant)) return item.body;
      const when = formatInstant(instant, locale, timeZone);
      return `${target.lesson_subject ?? item.body} · ${when}`;
    }

    case "payment": {
      const state =
        target.payment_state ??
        (isCalendarDate(target.paid_through) ? "coverage_ending" : undefined);
      const course = target.course_name;
      if (state === "coverage_ending" && isCalendarDate(target.paid_through)) {
        const date = formatCalendarDate(target.paid_through, locale);
        return course
          ? translatePortal(language, "{course} · Covered through {date}.", { course, date })
          : translatePortal(language, "Tuition is covered through {date}.", { date });
      }
      if (state === "due_soon" && isCalendarDate(target.due_date)) {
        const date = formatCalendarDate(target.due_date, locale);
        return course
          ? translatePortal(language, "{course} · Next payment due {date}.", { course, date })
          : translatePortal(language, "Next tuition payment is due {date}.", { date });
      }
      if (state === "overdue" && isCalendarDate(target.due_date)) {
        const date = formatCalendarDate(target.due_date, locale);
        return course
          ? translatePortal(language, "{course} · Payment was due {date}.", { course, date })
          : translatePortal(language, "Tuition payment was due {date}.", { date });
      }
      if (state === "received" && hasValidMoney(target.amount, target.currency)) {
        const amount = formatMinorMoney(target.amount!, target.currency!, locale);
        return course
          ? translatePortal(language, "{course} · {amount} recorded to your account.", {
              course,
              amount,
            })
          : translatePortal(language, "{amount} recorded to your account.", { amount });
      }
      if (state === "refunded" && hasValidMoney(target.amount, target.currency)) {
        const amount = formatMinorMoney(target.amount!, target.currency!, locale);
        return course
          ? translatePortal(language, "{course} · {amount} refunded.", { course, amount })
          : translatePortal(language, "{amount} refunded.", { amount });
      }
      return item.body;
    }

    case "teacher_evaluation": {
      if (!target.evaluation && !target.course_name) return item.body;
      const exam = translatePortal(
        language,
        target.evaluation === "final" ? "Final exam" : "Midterm exam",
      );
      return translatePortal(
        language,
        "{course} · {exam}. Complete the teacher evaluation to view your result.",
        {
          course: target.course_name ?? translatePortal(language, "Course"),
          exam,
        },
      );
    }

    case "exam": {
      if (target.exam === "midterm" || target.exam === "final") {
        const exam = translatePortal(
          language,
          target.exam === "final" ? "Final exam" : "Midterm exam",
        );
        const course = target.course_name ?? translatePortal(language, "Course");
        return translatePortal(language, "{course} · {exam} score is now available.", {
          course,
          exam,
        });
      }
      if (target.course_name) {
        return translatePortal(language, "{course} · Your exam score is now available.", {
          course: target.course_name,
        });
      }
      return item.body;
    }

    case "certificate": {
      if (!target.course_name) return item.body;
      return translatePortal(language, "{course} · Your course certificate is ready to view.", {
        course: target.course_name,
      });
    }

    case "schedule": {
      const course = target.course_name;
      if (target.schedule_action === "cancelled" && isIsoInstant(target.lesson_starts_at)) {
        const when = formatInstant(target.lesson_starts_at, locale, timeZone);
        return course
          ? translatePortal(language, "{course} · Lesson on {when} was cancelled.", {
              course,
              when,
            })
          : translatePortal(language, "Lesson on {when} was cancelled.", { when });
      }
      if (target.schedule_action === "rescheduled" && isIsoInstant(target.new_lesson_starts_at)) {
        const to = formatInstant(target.new_lesson_starts_at, locale, timeZone);
        if (isIsoInstant(target.lesson_starts_at)) {
          const from = formatInstant(target.lesson_starts_at, locale, timeZone);
          return course
            ? translatePortal(language, "{course} · Moved from {from} to {to}.", {
                course,
                from,
                to,
              })
            : translatePortal(language, "Moved from {from} to {to}.", { from, to });
        }
        return course
          ? translatePortal(language, "{course} · New time: {to}.", { course, to })
          : translatePortal(language, "New time: {to}.", { to });
      }
      if (target.schedule_action === "assigned" && course) {
        return translatePortal(language, "You were assigned to teach {course}.", { course });
      }
      return item.body;
    }

    case "attendance": {
      if (typeof target.unmarked_count !== "number" || target.unmarked_count <= 0) return item.body;
      const lessons = formatPortalCount(language, "lessons", target.unmarked_count);
      if (isCalendarDate(target.digest_date)) {
        const date = formatCalendarDate(target.digest_date, locale);
        return translatePortal(language, "{lessons} still need attendance marks ({date}).", {
          lessons,
          date,
        });
      }
      return translatePortal(language, "{lessons} still need attendance marks.", { lessons });
    }

    case "earnings": {
      if (!hasValidMoney(target.amount, target.currency)) return item.body;
      const amount = formatMinorMoney(target.amount!, target.currency!, locale);
      const course = target.course_name;
      if (target.earning_action === "approved") {
        return course
          ? translatePortal(language, "{course} · {amount} approved.", { course, amount })
          : translatePortal(language, "{amount} approved.", { amount });
      }
      if (target.earning_action === "paid") {
        return course
          ? translatePortal(language, "{course} · {amount} paid out.", { course, amount })
          : translatePortal(language, "{amount} paid out.", { amount });
      }
      return item.body;
    }

    default:
      return item.body;
  }
}

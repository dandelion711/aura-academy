import { translatePortal } from "../i18n/portal-messages.ts";
import { resolveLocalePreference } from "../i18n/locales.ts";

type Notification = {
  kind: string;
  body: string;
  target: {
    lesson_starts_at?: string;
    lesson_subject?: string;
    evaluation?: string;
    course_name?: string;
  };
};

/** Dates embedded by the server cannot be localized. Format the saved instant here. */
export function notificationBody(item: Notification, locale: string, timeZone?: string) {
  if (item.kind === "teacher_evaluation") {
    const language = resolveLocalePreference(null, [locale]);
    const exam = translatePortal(
      language,
      item.target.evaluation === "final" ? "Final exam" : "Midterm exam",
    );
    return translatePortal(
      language,
      "{course} · {exam}. Complete the teacher evaluation to view your result.",
      {
        course: item.target.course_name ?? translatePortal(language, "Course"),
        exam,
      },
    );
  }
  const instant = item.target.lesson_starts_at;
  if (
    item.kind !== "homework" ||
    !instant ||
    !/(Z|[+-]\d{2}:\d{2})$/.test(instant) ||
    !Number.isFinite(Date.parse(instant))
  )
    return item.body;
  const when = new Intl.DateTimeFormat(locale, {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(instant));
  return `${item.target.lesson_subject ?? item.body} · ${when}`;
}

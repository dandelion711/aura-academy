type Notification = {
  kind: string;
  body: string;
  target: { lesson_starts_at?: string; lesson_subject?: string };
};

/** Dates embedded by the server cannot be localized. Format the saved instant here. */
export function notificationBody(item: Notification, locale: string, timeZone?: string) {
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

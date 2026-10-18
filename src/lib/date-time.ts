/** Calendar dates stay fixed. Instants are displayed in the viewer's timezone by default. */
export function formatDisplayDate(
  value: string,
  locale: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" },
) {
  const calendarDate = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(calendarDate ? `${value}T12:00:00Z` : value);
  if (!Number.isFinite(date.getTime())) return "Not set";
  return date.toLocaleDateString(locale, {
    ...options,
    ...(calendarDate ? { timeZone: "UTC" } : {}),
  });
}

/** A six-week grid uses local calendar arithmetic so DST never skips a day. */
export function calendarMonthDays(month: Date): Date[] {
  const firstOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysSinceMonday = (firstOfMonth.getDay() + 6) % 7;
  const firstCell = new Date(month.getFullYear(), month.getMonth(), 1 - daysSinceMonday);
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(firstCell);
    day.setDate(firstCell.getDate() + index);
    return day;
  });
}

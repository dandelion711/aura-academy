export type CalendarEvent = {
  id: string;
  title: string;
  class_name: string;
  starts_at: string;
  duration_minutes: number;
  revision: number;
  modified_at: string;
};

function timestamp(value: string | number) {
  return new Date(value)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function text(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

// RFC 5545 folds at 75 octets, without splitting a UTF-8 character. A folded
// line's leading space counts towards that limit.
function fold(value: string) {
  const encoder = new TextEncoder();
  let result = "";
  let bytes = 0;
  for (const character of value) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      result += "\r\n ";
      bytes = 1;
    }
    result += character;
    bytes += size;
  }
  return result;
}

export function calendarDocument(events: CalendarEvent[]) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aura Academy//Live lesson schedule//EN",
    "CALSCALE:GREGORIAN",
    "NAME:Aura lessons",
    "X-WR-CALNAME:Aura lessons",
    "REFRESH-INTERVAL;VALUE=DURATION:P1D",
    "X-PUBLISHED-TTL:P1D",
  ];
  for (const event of events) {
    if (
      !/^[a-f0-9-]{36}$/.test(event.id) ||
      !Number.isInteger(event.duration_minutes) ||
      event.duration_minutes <= 0 ||
      !Number.isInteger(event.revision) ||
      event.revision < 0
    )
      throw new Error("Invalid calendar event");
    lines.push(
      "BEGIN:VEVENT",
      `UID:urn:uuid:${event.id}`,
      `DTSTAMP:${timestamp(event.modified_at)}`,
      `LAST-MODIFIED:${timestamp(event.modified_at)}`,
      `SEQUENCE:${event.revision}`,
      `DTSTART:${timestamp(event.starts_at)}`,
      `DTEND:${timestamp(Date.parse(event.starts_at) + event.duration_minutes * 60_000)}`,
      `SUMMARY:${text(`${event.title} · ${event.class_name}`)}`,
      "STATUS:CONFIRMED",
      "TRANSP:OPAQUE",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER;RELATED=START:-PT1H",
      `DESCRIPTION:${text(`${event.title} · ${event.class_name}`)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

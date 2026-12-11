import test from "node:test";
import assert from "node:assert/strict";
import { createCalendarFeedHandler, type CalendarFeedServices } from "./handler.ts";
import { calendarDocument, type CalendarEvent } from "./calendar.ts";

const base = "https://calendar.example.invalid/functions/v1/calendar-feed";
const owner = "a1000000-0000-4000-8000-000000000001";
const feed = "a2000000-0000-4000-8000-000000000001";
const event: CalendarEvent = {
  id: "a3000000-0000-4000-8000-000000000001",
  title: "Mathematics",
  class_name: "Evening class",
  starts_at: "2026-10-20T17:00:00+04:00",
  duration_minutes: 60,
  revision: 0,
  modified_at: "2026-10-18T08:00:00Z",
};

function fixture(overrides: Partial<CalendarFeedServices> = {}) {
  let active = false;
  let events = [structuredClone(event)];
  let reads = 0;
  let writes = 0;
  const handler = createCalendarFeedHandler({
    signingKey: "test-only-calendar-secret-with-at-least-32-bytes",
    publicUrl: base,
    authenticate: async (authorization) =>
      authorization === "Bearer student"
        ? { id: owner, readOnly: false }
        : authorization === "Bearer audit"
          ? { id: owner, readOnly: true }
          : null,
    manage: async (student, action) => {
      assert.equal(student, owner);
      if (action === "enable") {
        active = true;
        writes++;
      }
      if (action === "revoke") {
        active = false;
        writes++;
      }
      return active ? feed : null;
    },
    read: async (id) => {
      reads++;
      assert.equal(id, feed);
      return active ? events : null;
    },
    ...overrides,
  });
  const post = (action: string, authorization = "Bearer student", extra = {}) =>
    handler(
      new Request(base, {
        method: "POST",
        headers: { Authorization: authorization },
        body: JSON.stringify({ action, ...extra }),
      }),
    );
  const enable = async () => (await (await post("enable")).json()).url as string;
  return {
    handler,
    post,
    enable,
    reads: () => reads,
    writes: () => writes,
    events: (value: CalendarEvent[]) => {
      events = value;
    },
  };
}

test("a student's feed is persistent, scoped to verified Auth, and fetchable after app sign-out", async () => {
  const f = fixture();
  assert.deepEqual(await (await f.post("status")).json(), { url: null });
  const first = await f.post("enable", "Bearer student", { studentId: "someone-else" });
  const { url } = await first.json();
  assert.equal(first.headers.get("Cache-Control"), "no-store");
  assert.equal((await (await f.post("status")).json()).url, url);
  assert.equal(await f.enable(), url);
  const response = await f.handler(new Request(url));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Content-Type")!, /^text\/calendar/);
  assert.equal(response.headers.get("Content-Disposition"), "inline");
  assert.match(await response.text(), /SUMMARY:Mathematics · Evening class/);
  assert.equal((await f.handler(new Request(url, { method: "HEAD" }))).status, 200);
});

test("management accepts Supabase gateway paths while still rejecting subpaths", async () => {
  const f = fixture();
  const runtimeRoot = "https://edge-runtime.invalid/calendar-feed";
  const request = (path: string) =>
    new Request(path, {
      method: "POST",
      headers: { Authorization: "Bearer student" },
      body: JSON.stringify({ action: "status" }),
    });
  assert.equal((await f.handler(request(runtimeRoot))).status, 200);
  assert.equal((await f.handler(request(runtimeRoot + "/"))).status, 200);
  assert.equal((await f.handler(request(runtimeRoot + "/unrelated"))).status, 404);
  assert.equal(
    (await f.handler(request("https://edge-runtime.invalid/another-function"))).status,
    404,
  );
});

test("tampered and malformed credentials fail before reading student data", async () => {
  const f = fixture();
  const url = await f.enable();
  const tampered = url.replace(
    /([a-f0-9])\.ics$/,
    (_, character) => `${character === "0" ? "1" : "0"}.ics`,
  );
  for (const candidate of [tampered, `${base}/no-token.ics`, base, url.replace("v1.", "v2.")])
    assert.equal((await f.handler(new Request(candidate))).status, 404);
  assert.equal(f.reads(), 0);
});

test("event moves keep their UID and change the ETag; removals disappear from the full feed", async () => {
  const f = fixture();
  const url = await f.enable();
  const first = await f.handler(new Request(url));
  const etag = first.headers.get("ETag")!;
  const original = await first.text();
  assert.equal(
    (await f.handler(new Request(url, { headers: { "If-None-Match": `W/${etag}` } }))).status,
    304,
  );
  f.events([
    {
      ...event,
      starts_at: "2026-10-21T15:00:00Z",
      revision: 1,
      modified_at: "2026-10-18T09:00:00Z",
    },
  ]);
  const moved = await f.handler(new Request(url, { headers: { "If-None-Match": etag } }));
  assert.equal(moved.status, 200);
  assert.notEqual(moved.headers.get("ETag"), etag);
  const changed = await moved.text();
  assert.equal(changed.match(/UID:.+/)?.[0], original.match(/UID:.+/)?.[0]);
  assert.match(changed, /SEQUENCE:1/);
  assert.match(changed, /DTSTART:20261021T150000Z/);
  assert.equal(changed.match(/BEGIN:VEVENT/g)?.length, 1);
  f.events([]);
  assert.doesNotMatch(await (await f.handler(new Request(url))).text(), /BEGIN:VEVENT/);
});

test("revocation is checked before returning 304 or HEAD success", async () => {
  const f = fixture();
  const url = await f.enable();
  const etag = (await f.handler(new Request(url))).headers.get("ETag")!;
  assert.deepEqual(await (await f.post("revoke")).json(), { url: null });
  assert.equal(
    (await f.handler(new Request(url, { headers: { "If-None-Match": etag } }))).status,
    404,
  );
  assert.equal((await f.handler(new Request(url, { method: "HEAD" }))).status, 404);
});

test("management requires authentication and audit accounts cannot enable or revoke", async () => {
  const f = fixture();
  assert.equal((await f.post("enable", "")).status, 401);
  assert.equal((await f.post("enable", "Bearer stranger")).status, 401);
  assert.equal((await f.post("enable", "Bearer audit")).status, 403);
  assert.equal((await f.post("revoke", "Bearer audit")).status, 403);
  assert.equal((await f.post("status", "Bearer audit")).status, 200);
  assert.equal(f.writes(), 0);
  assert.equal((await f.post("download")).status, 400);
  assert.equal((await f.handler(new Request(base, { method: "DELETE" }))).status, 405);
  assert.equal(
    (
      await f.handler(
        new Request(base, {
          method: "POST",
          headers: { Authorization: "Bearer student" },
          body: "{",
        }),
      )
    ).status,
    400,
  );
  const url = await f.enable();
  assert.equal(
    (
      await f.handler(
        new Request(url, {
          method: "POST",
          headers: { Authorization: "Bearer student" },
          body: '{"action":"enable"}',
        }),
      )
    ).status,
    404,
  );
});

test("backend or serialization failures never masquerade as an empty calendar", async () => {
  const f = fixture({
    read: async () => {
      throw new Error("database unavailable");
    },
  });
  assert.equal((await f.handler(new Request(await f.enable()))).status, 503);
  const invalid = fixture();
  invalid.events([{ ...event, starts_at: "invalid-date" }]);
  assert.equal((await invalid.handler(new Request(await invalid.enable()))).status, 503);
  assert.equal((await fixture({ signingKey: "" }).post("enable")).status, 503);
  assert.equal(
    (
      await fixture({
        manage: async () => {
          throw new Error("student_required");
        },
      }).post("enable")
    ).status,
    403,
  );
  assert.equal(
    (
      await fixture({
        manage: async () => {
          throw new Error("calendar_access_denied");
        },
      }).post("enable")
    ).status,
    403,
  );
});

test("iCalendar text is escaped, folded by UTF-8 octets, and uses absolute UTC instants", () => {
  const document = calendarDocument([
    { ...event, title: "Русский язык 🗓️ ".repeat(20) + "\r\nEND:VEVENT\n,;\\" },
  ]);
  for (const line of document.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.equal(document.match(/\r\nEND:VEVENT/g)?.length, 1);
  const unfolded = document.replace(/\r\n /g, "");
  assert.match(unfolded, /\\nEND:VEVENT\\n\\,\\;\\\\/);
  assert.match(document, /DTSTART:20261020T130000Z/);
  assert.match(document, /DTEND:20261020T140000Z/);
  assert.match(document, /DTSTAMP:20261018T080000Z/);
  assert.doesNotMatch(document, /METHOD:|ATTENDEE:|ORGANIZER:/);
  assert.equal(calendarDocument([event]), calendarDocument([event]));
  const dst = calendarDocument([
    { ...event, starts_at: "2026-11-01T01:30:00-04:00", duration_minutes: 120 },
  ]);
  assert.match(dst, /DTSTART:20261101T053000Z/);
  assert.match(dst, /DTEND:20261101T073000Z/);
});

test("feeds suggest daily refresh and include a single one-hour display reminder per lesson", () => {
  const original = calendarDocument([event]);
  assert.match(original, /REFRESH-INTERVAL;VALUE=DURATION:P1D\r\n/);
  assert.match(original, /X-PUBLISHED-TTL:P1D\r\n/);
  assert.equal(original.match(/BEGIN:VALARM/g)?.length, 1);
  assert.match(original, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER;RELATED=START:-PT1H\r\n/);
  assert.match(original, /DESCRIPTION:Mathematics · Evening class\r\nEND:VALARM/);
  const moved = calendarDocument([{ ...event, starts_at: "2026-10-21T15:00:00Z", revision: 1 }]);
  assert.match(moved, /DTSTART:20261021T150000Z/);
  assert.match(moved, /TRIGGER;RELATED=START:-PT1H/);
  assert.equal(moved.match(/UID:.+/)?.[0], original.match(/UID:.+/)?.[0]);
  assert.doesNotMatch(calendarDocument([]), /VALARM/);
});

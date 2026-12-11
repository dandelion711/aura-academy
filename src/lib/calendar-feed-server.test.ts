import test from "node:test";
import assert from "node:assert/strict";
import { createCalendarFeedProxy } from "./calendar-feed-server.ts";

const validToken = `v1.a2000000-0000-4000-8000-000000000001.${"a".repeat(64)}.ics`;

test("calendar feed proxy forwards valid GET/HEAD with ETag and rejects bad tokens/methods", async () => {
  const calls: Array<{ url: string; method: string; ifNoneMatch: string | null }> = [];
  const proxy = createCalendarFeedProxy({
    url: "https://example.supabase.co/",
    fetch: async (input, init) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(input),
        method: init?.method ?? "GET",
        ifNoneMatch: headers.get("If-None-Match"),
      });
      if (headers.get("If-None-Match") === '"abc"') {
        return new Response(null, {
          status: 304,
          headers: {
            ETag: '"abc"',
            "Cache-Control": "private, no-cache, must-revalidate",
          },
        });
      }
      return new Response("BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n", {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": "inline",
          ETag: '"abc"',
          "Cache-Control": "private, no-cache, must-revalidate",
        },
      });
    },
  });

  const post = await proxy(
    new Request(`https://aura-academy.uk/calendar/${validToken}`, { method: "POST" }),
    validToken,
  );
  assert.equal(post.status, 405);

  const badToken = await proxy(
    new Request("https://aura-academy.uk/calendar/not-a-token.ics"),
    "not-a-token.ics",
  );
  assert.equal(badToken.status, 404);
  assert.equal(calls.length, 0);

  const ok = await proxy(new Request(`https://aura-academy.uk/calendar/${validToken}`), validToken);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("Content-Type"), "text/calendar; charset=utf-8");
  assert.equal(ok.headers.get("ETag"), '"abc"');
  assert.match(await ok.text(), /BEGIN:VCALENDAR/);

  const notModified = await proxy(
    new Request(`https://aura-academy.uk/calendar/${validToken}`, {
      headers: { "If-None-Match": '"abc"' },
    }),
    validToken,
  );
  assert.equal(notModified.status, 304);
  assert.equal(calls[1].ifNoneMatch, '"abc"');

  const head = await proxy(
    new Request(`https://aura-academy.uk/calendar/${validToken}`, { method: "HEAD" }),
    validToken,
  );
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});

test("calendar feed proxy fails closed with 503 on upstream failure", async () => {
  const proxy = createCalendarFeedProxy({
    url: "https://example.supabase.co",
    fetch: async () => {
      throw new Error("network down");
    },
  });
  const response = await proxy(
    new Request(`https://aura-academy.uk/calendar/${validToken}`),
    validToken,
  );
  assert.equal(response.status, 503);
});

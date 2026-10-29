import test from "node:test";
import assert from "node:assert/strict";
import { notificationBody } from "./notification-presentation.ts";

import { loadPortalCatalog } from "../i18n/portal-messages.ts";
await Promise.all([loadPortalCatalog("ru"), loadPortalCatalog("zh")]);

test("homework notifications convert both lesson day and clock time for each student", () => {
  const item = {
    kind: "homework",
    body: "Speaking",
    target: { lesson_starts_at: "2026-10-06T00:30:00+04:00", lesson_subject: "Speaking" },
  };
  assert.match(notificationBody(item, "en-GB", "America/Los_Angeles"), /5 Oct 2026.*13:30/);
  assert.match(notificationBody(item, "en-GB", "Asia/Tokyo"), /6 Oct 2026.*05:30/);
  assert.match(notificationBody(item, "ru-RU", "Asia/Tokyo"), /2026.*05:30/);
});

test("homework notifications use occurrence-date daylight saving", () => {
  const item = {
    kind: "homework",
    body: "Speaking",
    target: { lesson_starts_at: "2026-01-09T12:00:00Z" },
  };
  assert.match(notificationBody(item, "en-GB", "Europe/Berlin"), /13:00/);
  item.target.lesson_starts_at = "2026-07-10T12:00:00Z";
  assert.match(notificationBody(item, "en-GB", "Europe/Berlin"), /14:00/);
});

test("legacy notifications and invalid or ambiguous timestamps preserve their message", () => {
  for (const instant of [undefined, "invalid", "2026-10-06T00:30:00"]) {
    const item = {
      kind: "homework",
      body: "Original message",
      target: { lesson_starts_at: instant },
    };
    assert.equal(notificationBody(item, "en-GB", "Asia/Tokyo"), item.body);
  }
  assert.equal(
    notificationBody({ kind: "announcement", body: "News", target: {} }, "en-GB"),
    "News",
  );
});

test("teacher evaluation notifications localize the exam and keep the course name", () => {
  const item = {
    kind: "teacher_evaluation",
    body: "Server fallback",
    target: { evaluation: "midterm", course_name: "Chinese B2" },
  };
  assert.equal(
    notificationBody(item, "en-GB"),
    "Chinese B2 · Midterm exam. Complete the teacher evaluation to view your result.",
  );
  assert.equal(
    notificationBody({ ...item, target: { ...item.target, evaluation: "final" } }, "ru-RU"),
    "Chinese B2 · Итоговый экзамен. Заполните оценку преподавателя, чтобы увидеть результат.",
  );
});

// Identical synthetic data for before/after audits. Never call a live backend.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { emptyState, execute, balances, addDays } from "../src/lib/course-platform/domain.ts";

export const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("A local backend URL is required for request interception");
export const studentId = "10000000-0000-4000-8000-000000000001";
const teacherId = "20000000-0000-4000-8000-000000000001";
export const now = new Date().toISOString();
const today = now.slice(0, 10);
export const identity = (value) => {
  const hash = createHash("md5").update(`aura/course-platform/${value}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20)}`;
};
let revision = 0;
const commands = [];
for (const [index, name] of ["English B2 · Autumn", "English B1 · Second cohort"].entries()) {
  const courseId = `glisse-class-${index}`;
  const push = (type, data) =>
    commands.push({
      id: `fixture-${++revision}`,
      type,
      courseId: type === "course.create" ? undefined : courseId,
      reason: "Synthetic audit",
      data,
    });
  push("course.create", {
    id: courseId,
    name,
    level: index ? "B1" : "B2",
    start: addDays(today, -28),
    end: addDays(today, 56),
    timezone: "UTC",
    subjects: [{ id: "speaking", name: "Speaking" }],
  });
  push("plan.set", {
    series: `weekly-${index}`,
    subjectId: "speaking",
    from: addDays(today, -28),
    days: [1, 3],
    time: "12:00",
    minutes: 60,
    teachers: [teacherId],
  });
  push("enrollment.set", { studentId, from: addDays(today, -28) });
  push("tuition.set", { from: addDays(today, -28), amount: 10000, currency: "AED" });
  push("course.status", { status: "active" });
}
const state = execute(
  emptyState(),
  commands,
  { id: "audit-admin", role: "admin", active: true },
  `${addDays(today, -29)}T00:00:00Z`,
  0,
);
for (const lesson of state.sessions) {
  if (Date.parse(lesson.startsAt) < Date.parse(now)) {
    lesson.status = "delivered";
    lesson.attendance = { [studentId]: { status: "present", charge: true } };
  }
}
const keys = [
  ...state.courses.map((course) => course.id),
  ...state.courses.flatMap((course) =>
    course.subjects.map((subject) => `${course.id}/${subject.id}`),
  ),
  ...state.sessions.map((lesson) => lesson.id),
];
export const profile = {
  id: studentId,
  role: "student",
  full_name: "Maya Chen",
  email: "glisse-student@example.invalid",
  status: "active",
  class_enrollments: state.courses.map((course) => ({
    class_id: identity(course.id),
    status: "active",
    classes: { level: course.level },
  })),
};
const user = {
  id: studentId,
  email: profile.email,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: now,
};
const expiry = Math.floor(Date.now() / 1000) + 86400;
export const session = {
  access_token: `e30.${Buffer.from(JSON.stringify({ sub: studentId, role: "authenticated", exp: expiry })).toString("base64url")}.test`,
  refresh_token: "synthetic-refresh",
  token_type: "bearer",
  expires_in: 86400,
  expires_at: expiry,
  user,
};
export const storageKey = `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`;
export const snapshot = {
  state,
  balances: balances(state, now),
  now,
  identities: Object.fromEntries(keys.map((key) => [key, identity(key)])),
  people: [
    { id: studentId, name: profile.full_name, role: "student" },
    { id: teacherId, name: "Elena Rossi", role: "teacher" },
  ],
  meetingUrls: {},
};

export function createFixture() {
  let read = false;
  let calendarEnabled = false;
  const calls = [];
  return {
    calls,
    respond(url, method, body) {
      const path = new URL(url).pathname;
      calls.push({ path, method });
      if (method === "OPTIONS") return { body: {} };
      if (path === "/auth/v1/token") return { body: session };
      if (path === "/auth/v1/user") return { body: user };
      if (path === "/rest/v1/profiles") return { body: profile };
      if (path === "/functions/v1/course-platform") return { body: snapshot };
      if (path === "/functions/v1/calendar-feed") {
        if (body?.action === "enable") calendarEnabled = true;
        if (body?.action === "revoke") calendarEnabled = false;
        return {
          body: {
            url: calendarEnabled
              ? `${backend}/functions/v1/calendar-feed/v1.a2000000-0000-4000-8000-000000000001.${"a".repeat(64)}.ics`
              : null,
          },
        };
      }
      if (path === "/rest/v1/rpc/mark_notifications_read") {
        read = true;
        return { body: null };
      }
      if (path === "/rest/v1/notifications") {
        const items = [
          {
            id: "glisse-notice",
            kind: "announcement",
            title: "Your class update",
            body: "Your next lesson is ready.",
            target: { view: "attendance" },
            created_at: now,
            read_at: read ? now : null,
            resolved_at: null,
          },
        ];
        return {
          body: items,
          count: new URL(url).searchParams.has("read_at") ? (read ? 0 : 1) : 1,
        };
      }
      if (path === "/rest/v1/rpc/certificate_directory")
        return { body: { courses: [], people: [], enrollments: [] } };
      if (path === "/functions/v1/student-login-link")
        return { body: { state: "valid", display_name: "Maya Chen" } };
      return { body: [] };
    },
  };
}

export function fixtureHeaders(count) {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-headers":
      "authorization, apikey, content-type, accept-profile, content-profile, prefer, range, range-unit, x-client-info, x-supabase-api-version, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
    "access-control-allow-methods": "GET,POST,PATCH,HEAD,OPTIONS",
    "access-control-expose-headers": "content-range",
    ...(count === undefined ? {} : { "content-range": count ? `0-${count - 1}/${count}` : "*/0" }),
    "content-type": "application/json",
  };
}

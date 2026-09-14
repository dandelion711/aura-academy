// Extends the disposable fixture from test-course-platform-live.mjs.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((x) => x.includes("="))
    .map((x) => {
      const i = x.indexOf("=");
      return [x.slice(0, i), x.slice(i + 1).replace(/^['"]|['"]$/g, "")];
    }),
);
const accounts = JSON.parse(readFileSync(process.env.AURA_COURSE_TEST_ACCOUNTS, "utf8"));
const fixture = JSON.parse(readFileSync("/tmp/aura-live-fixture.json", "utf8"));
const [admin, student] = accounts;
let passed = 0;
const check = (v, label) => {
  assert.ok(v, label);
  passed++;
  console.log(`PASS ${label}`);
};
async function api(a, body) {
  const r = await fetch(env.VITE_SUPABASE_URL + "/functions/v1/course-platform", {
    method: "POST",
    headers: {
      apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${a.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const x = await r.json();
  assert.equal(r.status, 200, x.error);
  return x;
}
async function apply(type, data) {
  const id = crypto.randomUUID();
  fixture.ids.push(id);
  const commands = [
    { id, type, data, courseId: fixture.courseId, reason: "Disposable subscription validation" },
  ];
  const p = await api(admin, { action: "preview", commands });
  return api(admin, { action: "apply", commands, token: p.token, acknowledgeIssues: true });
}
const account = (x) =>
  x.balances.find(
    (a) => a.courseId === fixture.courseId && a.studentId === student.id && a.currency === "AED",
  );
try {
  const initial = await api(admin, { action: "load" });
  let r = await apply("tuition.convert", {
    from: "2026-10-01",
    ids: initial.state.obligations
      .filter((o) => o.courseId === fixture.courseId && o.active)
      .map((o) => o.id),
    basis: "month",
    amount: 10000,
    currency: "AED",
    releaseCommitments: true,
  });
  check(account(r).credit === 5000, "Monthly conversion releases excess prepaid credit");
  r = await apply("plan.remove", {
    id: r.state.plans.find((p) => p.courseId === fixture.courseId).id,
  });
  check(
    r.state.sessions
      .filter((l) => l.courseId === fixture.courseId)
      .every((l) => l.status === "cancelled") && account(r).allocated === 10000,
    "Subscription remains payable with no teaching sessions",
  );
  r = await apply("course.edit", { end: "2026-11-30" });
  check(
    r.state.obligations.filter(
      (o) => o.courseId === fixture.courseId && o.active && o.basis === "month",
    ).length === 2 && account(r).outstanding === 5000,
    "No-teaching month produces one additional calendar subscription",
  );
  const own = await api(student, { action: "load" });
  check(
    own.state.obligations.filter((o) => o.active).every((o) => o.billingPeriod?.until) &&
      own.state.audit.length === 0,
    "Student reload includes period coverage without private audit",
  );
  r = await apply("receipt.record", {
    studentId: student.id,
    amount: 2500,
    currency: "AED",
    date: "2026-09-13",
    reference: "Disposable pending receipt",
    status: "pending",
  });
  check(account(r).received === 15000, "Pending payment contributes no usable funds");
  const receipt = r.state.events.find((e) => e.reference === "Disposable pending receipt");
  r = await apply("receipt.status", { id: receipt.id, status: "settled" });
  check(
    account(r).received === 17500 && account(r).outstanding === 2500,
    "Manual settlement allocates funds once",
  );
  r = await apply("receipt.chargeback", { id: receipt.id, amount: 2500 });
  check(
    account(r).received === 15000 && account(r).outstanding === 5000,
    "Chargeback restores outstanding subscription debt without erasing the fee",
  );
  check(
    r.state.events.find((e) => e.id === receipt.id).status === "settled" &&
      r.state.events.some((e) => e.source === receipt.id && e.kind === "chargeback"),
    "Original settlement and linked chargeback both remain in history",
  );
  console.log(JSON.stringify({ subscriptionChecks: passed }));
} finally {
  writeFileSync("/tmp/aura-live-fixture.json", JSON.stringify(fixture), { mode: 0o600 });
}

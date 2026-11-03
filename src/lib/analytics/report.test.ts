import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregate,
  buildReport,
  converted,
  csvCell,
  monthRange,
  validateQuery,
  type AnalyticsQuery,
} from "./report.ts";
import { analyticsFixture } from "./demo.ts";
import { balances } from "../course-platform/domain.ts";
const now = "2026-11-25T12:00:00Z";
const query: AnalyticsQuery = {
  ...monthRange("2026-11"),
  timezone: "UTC",
  courseId: "",
  tab: "students",
  page: 1,
  search: "",
};
function fixture() {
  const { state, people } = analyticsFixture(now);
  return { state, people, accounts: balances(state, now) };
}
test("monthly billing uses committed charges and original integer currencies", () => {
  const { state, accounts } = fixture();
  const result = aggregate(state, accounts, query.from, query.to, "", "UTC", now);
  assert.deepEqual(result.billed, { AED: 1920000, USD: 288000 });
  assert.deepEqual(result.cash, { AED: 960000, USD: 144000 });
  assert.deepEqual(result.cost, { AED: 480000, USD: 72000 });
  assert.deepEqual(result.paidInPeriod, { AED: 120000, USD: 18000 });
  state.obligations[0].retired = true;
  state.obligations[1].committed = false;
  assert.equal(aggregate(state, accounts, query.from, query.to).billed.AED, 1800000);
});
test("payment recording date is independent of earning date, timezone and recovery are respected", () => {
  const { state, accounts } = fixture();
  state.audit = [state.audit[0]];
  state.audit[0].at = "2026-12-01T00:30:00Z";
  let result = aggregate(state, accounts, query.from, query.to);
  assert.deepEqual(result.paidInPeriod, {});
  assert.equal(result.paidTowardEarnings.AED, 120000);
  result = aggregate(state, accounts, query.from, query.to, "", "America/New_York");
  assert.equal(result.paidInPeriod.AED, 30000);
  state.audit.push({
    ...structuredClone(state.audit[0]),
    id: "recovery",
    command: {
      ...state.audit[0].command,
      type: "earning.recover",
      data: { ...state.audit[0].command.data, amount: 5000 },
    },
  });
  state.audit.push(state.audit[0]);
  assert.equal(
    aggregate(state, accounts, query.from, query.to, "", "America/New_York").paidInPeriod.AED,
    25000,
  );
  assert.equal(aggregate(state, accounts, "2026-12-01", "2026-12-31").paidInPeriod.AED, 25000);
  assert.deepEqual(aggregate(state, accounts, "2026-12-01", "2026-12-31").cost, {});
});
test("pending, opening, transfer events excluded; refunds and scoped split legs retained", () => {
  const { state, accounts } = fixture();
  const receipt = structuredClone(state.events[0]);
  state.events = [receipt];
  state.events.push(
    { ...receipt, id: "pending", status: "pending" },
    { ...receipt, id: "opening", kind: "opening" },
    { ...receipt, id: "transfer", kind: "transfer" },
  );
  state.events.push({
    ...receipt,
    id: "refund",
    kind: "refund",
    amount: 1000,
    legs: [{ ...receipt.legs[0], amount: -1000 }],
  });
  const result = aggregate(state, accounts, query.from, query.to);
  assert.equal(result.cash.AED, 239000);
  assert.equal(result.returned.AED, 1000);
  assert.deepEqual(aggregate(state, accounts, query.from, query.to, "analytics-course-1").cash, {});
});
test("shared wallets are counted once; cohort filters reuse authoritative allocation", () => {
  const { state, accounts } = fixture();
  const first = accounts[0];
  const duplicated = [
    { ...first, accountFunds: 800, sharedAccountFunds: 1200 },
    { ...first, courseId: "second", accountFunds: 400, sharedAccountFunds: 1200 },
  ];
  const result = aggregate(state, duplicated, query.from, query.to);
  assert.equal(result.prepaid[first.currency], 1200);
  const scoped = aggregate(state, accounts, query.from, query.to, "analytics-course-0");
  const all = aggregate(state, accounts, query.from, query.to);
  assert.deepEqual(
    scoped.charges,
    all.charges.filter((c) => c.courseId === "analytics-course-0"),
  );
});
test("missing attendance stays unknown and paused students do not inflate opportunities", () => {
  const { state, accounts } = fixture();
  const student = state.enrollments[0].studentId;
  delete state.sessions[0].attendance![student];
  const result = aggregate(state, accounts, query.from, query.to);
  assert.equal(result.opportunities, 48);
  assert.equal(result.marked, 47);
  state.enrollments[0].pauses = [{ from: query.from, until: null }];
  const paused = aggregate(state, accounts, query.from, query.to);
  assert.equal(paused.opportunities, 40);
  assert.equal(paused.marked, 40);
});
test("register is server-paginated and search never changes financial summary", () => {
  const { state, people, accounts } = fixture();
  for (let n = 0; n < 60; n++) {
    const id = `extra-${String(n).padStart(2, "0")}`;
    people.push({ id, name: id });
    state.events.push({
      ...state.events[0],
      id,
      legs: [{ ...state.events[0].legs[0], studentId: id }],
    });
  }
  const first = buildReport(state, accounts, people, query, now);
  const last = buildReport(state, accounts, people, { ...query, page: 3 }, now);
  assert.equal(first.rows.length, 25);
  assert.equal(last.rows.length, 16);
  assert.equal(first.totalRows, 66);
  assert.equal(new Set([...first.rows, ...last.rows].map((r) => r.id)).size, 41);
  const search = buildReport(state, accounts, people, { ...query, search: "Maya" }, now);
  assert.equal(search.totalRows, 1);
  assert.deepEqual(search.summary, first.summary);
  assert.equal(first.daily.length, 30);
  assert.equal("audit" in first, false);
  assert.equal("state" in first, false);
});
test("currency conversion observes currency precision and refuses incomplete totals", () => {
  const rates = [
    { base: "USD", quote: "JPY", rate: 150, date: "2026-11-25" },
    { base: "USD", quote: "KWD", rate: 0.3, date: "2026-11-25" },
  ];
  assert.equal(converted({ USD: 100, JPY: 150, KWD: 300 }, "USD", rates), 3);
  assert.equal(converted({ USD: 100, EUR: 100 }, "USD", rates), null);
  assert.equal(converted({ USD: 100, EUR: 0 }, "USD", rates), 1);
  assert.equal(converted({ USD: -100 }, "USD", []), -1);
});
test("date ranges and CSV values reject invalid dates and spreadsheet formulas", () => {
  assert.deepEqual(monthRange("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
  for (const from of ["2026-02-30", "garbage", "2024-01-01"])
    assert.throws(() => validateQuery({ ...query, from }));
  assert.throws(() => validateQuery({ ...query, timezone: "Invalid" }));
  assert.throws(() => validateQuery({ ...query, page: 0 }));
  assert.equal(csvCell("  =1+1"), '"\'  =1+1"');
  assert.equal(csvCell(-10), '"-10"');
  assert.equal(csvCell('Maya "Chen"'), '"Maya ""Chen"""');
});

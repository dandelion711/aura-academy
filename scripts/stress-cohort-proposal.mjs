// Executable design model, not the portal implementation or a database load test.
// Only civil-date segmentation, prospective tuition/commitments, money allocation,
// bounded lesson overrides, and optimistic command guards are modeled here.
import assert from "node:assert/strict";

const clone = (value) => structuredClone(value);
const weekday = (day) => ((day % 7) + 7) % 7;
function generate(segments) {
  const result = [];
  for (const segment of segments) {
    for (const dow of segment.days) {
      let day = segment.from + ((dow - weekday(segment.from) + 7) % 7);
      for (; day < segment.until; day += 7) result.push(day);
    }
  }
  return result.sort((a, b) => a - b);
}

let calendarCases = 0;
for (let oldDay = 0; oldDay < 7; oldDay++) {
  for (let newDay = 0; newDay < 7; newDay++) {
    for (let boundary = 1; boundary <= 28; boundary++) {
      for (const duration of [1, 7, 14]) {
        const end = boundary + duration;
        const segments = [
          { from: 0, until: boundary, days: [oldDay] },
          { from: boundary, until: end, days: [newDay] },
          { from: end, until: 49, days: [oldDay] },
        ];
        const actual = generate(segments);
        // Independent daily membership oracle, rather than recurrence stepping.
        const expected = Array.from({ length: 49 }, (_, day) => day).filter(
          (day) => weekday(day) === (day >= boundary && day < end ? newDay : oldDay),
        );
        assert.deepEqual(actual, expected);
        assert.equal(actual.length, new Set(actual).size);
        assert.deepEqual(
          actual.filter((d) => d < boundary),
          generate([segments[0]]),
        );
        calendarCases++;
      }
    }
  }
}

const bucket = (account, currency) => `${account}:${currency}`;
function newState() {
  return {
    terms: Object.fromEntries(
      ["s1/c1", "s1/c2", "s2/c1", "s2/c2"].map((id) => [
        id,
        [{ from: 0, amount: 8000, currency: "AED" }],
      ]),
    ),
    lessons: Array.from({ length: 24 }, (_, id) => ({
      id: `l${id}`,
      account: ["s1/c1", "s1/c2", "s2/c1", "s2/c2"][id % 4],
      day: id,
      cancelled: false,
      committed: null,
    })),
    overrides: {},
    events: [],
    receiptsSeen: {},
    revision: 0,
    accepted: {},
  };
}
function price(state, lesson) {
  if (lesson.committed) return clone(lesson.committed);
  if (state.overrides[lesson.id]) return clone(state.overrides[lesson.id]);
  const applicable = state.terms[lesson.account].filter((term) => term.from <= lesson.day).at(-1);
  assert.ok(applicable, "Every projected lesson has applicable terms in this model");
  return { amount: applicable.amount, currency: applicable.currency };
}
function evaluate(state) {
  const funds = {};
  for (const event of state.events) funds[event.bucket] = (funds[event.bucket] ?? 0) + event.amount;
  const remaining = { ...funds },
    charges = [];
  for (const lesson of [...state.lessons].sort(
    (a, b) => a.day - b.day || a.id.localeCompare(b.id),
  )) {
    const terms = price(state, lesson),
      key = bucket(lesson.account, terms.currency);
    const amount = lesson.cancelled ? 0 : terms.amount;
    const paid = Math.min(amount, remaining[key] ?? 0);
    remaining[key] = (remaining[key] ?? 0) - paid;
    charges.push({ id: lesson.id, key, amount, paid, day: lesson.day });
  }
  return { funds, credit: remaining, charges };
}
function settleCommitments(state) {
  for (const charge of evaluate(state).charges) {
    const lesson = state.lessons.find((item) => item.id === charge.id);
    if (charge.paid > 0 && !lesson.committed) lesson.committed = price(state, lesson);
  }
}
function assertInvariants(state, frozen) {
  const report = evaluate(state);
  assert.deepEqual(evaluate(state), report, "Re-evaluation must be deterministic");
  for (const key of new Set([...Object.keys(report.funds), ...Object.keys(report.credit)])) {
    const paid = report.charges
      .filter((charge) => charge.key === key)
      .reduce((sum, charge) => sum + charge.paid, 0);
    assert.equal(
      paid + (report.credit[key] ?? 0),
      report.funds[key] ?? 0,
      "Money must be conserved separately in each account/currency",
    );
    assert.ok((report.credit[key] ?? 0) >= 0);
  }
  for (const charge of report.charges) {
    assert.ok(Number.isSafeInteger(charge.amount) && Number.isSafeInteger(charge.paid));
    assert.ok(charge.paid >= 0 && charge.paid <= charge.amount);
  }
  for (const lesson of state.lessons) {
    if (frozen.has(lesson.id))
      assert.deepEqual(
        lesson.committed,
        frozen.get(lesson.id),
        "Commitments survive moves, cancellations, price/currency changes, and refunds",
      );
    if (lesson.committed) frozen.set(lesson.id, clone(lesson.committed));
  }
  assert.equal(state.lessons.length, new Set(state.lessons.map((lesson) => lesson.id)).size);
}

// A fixed example of the revised bounded-scope semantics.
const bounded = newState();
bounded.overrides.l0 = { amount: 7000, currency: "GBP" };
bounded.overrides.l4 = { amount: 7000, currency: "GBP" };
bounded.lessons[4].day = 25;
bounded.lessons[0].cancelled = true;
assert.equal(price(bounded, bounded.lessons[8]).currency, "AED");
assert.equal(price(bounded, bounded.lessons[4]).currency, "GBP");
assert.equal(bounded.terms["s1/c1"][0].currency, "AED");
bounded.lessons[0].cancelled = false;
assert.equal(price(bounded, bounded.lessons[0]).currency, "GBP");

let seed = 0x20260912;
const random = (max) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 0x100000000) * max);
};
const operations = {};
let transitions = 0;
for (let sequence = 0; sequence < 200; sequence++) {
  const state = newState(),
    frozen = new Map();
  for (let step = 0; step < 100; step++) {
    const lesson = state.lessons[random(state.lessons.length)];
    const operation = random(8);
    operations[operation] = (operations[operation] ?? 0) + 1;
    if (operation === 0) lesson.day = random(35); // Move a physical session.
    if (operation === 1) lesson.cancelled = !lesson.cancelled; // Free cancellation/restoration.
    if (operation === 2) {
      // Insert/replace a dated base term, preserving explicit overrides.
      const from = random(25);
      state.terms[lesson.account] = state.terms[lesson.account].filter(
        (term) => term.from !== from,
      );
      state.terms[lesson.account].push({
        from,
        amount: random(15001),
        currency: ["AED", "USD", "GBP"][random(3)],
      });
      state.terms[lesson.account].sort((a, b) => a.from - b.from);
    }
    if (operation === 3) {
      // Next N binds the selected IDs, not a perpetually sliding window.
      const selected = state.lessons
        .filter((item) => item.account === lesson.account && !item.cancelled && !item.committed)
        .sort((a, b) => a.day - b.day || a.id.localeCompare(b.id))
        .slice(0, random(4) + 1);
      for (const item of selected)
        state.overrides[item.id] = {
          amount: random(12001),
          currency: ["AED", "USD", "GBP"][random(3)],
        };
    }
    if (operation === 4) {
      // Receipt in any modeled currency, even an old currency.
      const id = `${sequence}/${step}`,
        terms = price(state, lesson);
      const event = {
        id,
        bucket: bucket(lesson.account, terms.currency),
        amount: random(20001) + 1,
      };
      const record = () => {
        if (!state.receiptsSeen[id]) {
          state.events.push(clone(event));
          state.receiptsSeen[id] = true;
        }
      };
      record();
      record();
      assert.equal(state.events.filter((item) => item.id === id).length, 1);
    }
    if (operation === 5) {
      // Model only a refund of free credit, not a provider chargeback.
      const [key, credit] =
        Object.entries(evaluate(state).credit).find(([, amount]) => amount > 0) ?? [];
      if (key)
        state.events.push({
          id: `refund/${sequence}/${step}`,
          bucket: key,
          amount: -(random(credit) + 1),
        });
    }
    if (operation === 6 && !lesson.committed) lesson.committed = price(state, lesson); // Explicit agreement/invoice/delivery.
    if (operation === 7) assert.deepEqual(evaluate(clone(state)), evaluate(state)); // Reload/rebuild.
    settleCommitments(state);
    assertInvariants(state, frozen);
    transitions++;
  }
}
assert.equal(Object.keys(operations).length, 8, "All operation classes must be exercised");

// Optimistic command contract: retry recognition precedes stale-revision rejection.
function apply(state, requestId, expectedRevision, payload, shouldFail = false) {
  const fingerprint = JSON.stringify(payload);
  if (state.accepted[requestId]) {
    assert.equal(
      state.accepted[requestId],
      fingerprint,
      "Request ID reused with a different payload",
    );
    return state;
  }
  assert.equal(state.revision, expectedRevision, "Stale preview");
  const draft = clone(state);
  draft.lessons[0].day = payload.day;
  if (shouldFail) throw new Error("Injected failure");
  draft.accepted[requestId] = fingerprint;
  draft.revision++;
  return draft;
}
let guarded = newState();
const original = clone(guarded);
assert.throws(() => apply(guarded, "failure", 0, { day: 5 }, true), /Injected failure/);
assert.deepEqual(guarded, original);
guarded = apply(guarded, "edit", 0, { day: 5 });
assert.deepEqual(apply(guarded, "edit", 0, { day: 5 }), guarded);
assert.throws(() => apply(guarded, "edit", 1, { day: 6 }), /different payload/);
assert.throws(() => apply(guarded, "other-admin", 0, { day: 6 }), /Stale preview/);

console.log(
  JSON.stringify(
    {
      kind: "design-model-only",
      calendarCases,
      financeSequences: 200,
      transitions,
      operationCounts: operations,
      commandGuardCases: 4,
      boundedScopeExample: "passed",
      result: "All modeled checks passed",
      excluded:
        "Real database transactions/concurrency, timezone conversion/DST, lesson split/merge mapping, enrollment, tuition packages, teacher payroll, external payments, and UI are not modeled.",
    },
    null,
    2,
  ),
);

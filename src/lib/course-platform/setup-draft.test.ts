import test from "node:test";
import assert from "node:assert/strict";
import { newCohortSetup, buildCohortSetupCommands } from "./cohort-setup.ts";
import {
  createSetupSaveQueue,
  setupSnapshot,
  setupPayloadSchema,
  setupSnapshotKey,
} from "./setup-draft.ts";

test("lost-response reconciliation tolerates jsonb reordering nested rate keys", () => {
  const draft = newCohortSetup("UTC");
  const rate = { amount: "10", currency: "AED", basis: "hour" as const };
  draft.rates = { z: rate, a: rate };
  const snapshot = setupSnapshot(draft, 3, null, { name: "", email: "" });
  const reordered = structuredClone(snapshot);
  reordered.payload.draft.rates = { a: rate, z: rate };
  assert.equal(setupSnapshotKey(snapshot), setupSnapshotKey(reordered));
  reordered.step = 4;
  assert.notEqual(setupSnapshotKey(snapshot), setupSnapshotKey(reordered));
});

test("incomplete forms round-trip while credentials and tokens never enter a snapshot", () => {
  const draft = newCohortSetup("UTC");
  draft.students.push({
    id: "student",
    name: "Student",
    from: "",
    amount: "",
    paid: "0",
    paymentDate: "",
    reference: "",
    password: "secret",
    loginLink: "secret-link",
  } as never);
  const snapshot = setupSnapshot(
    { ...draft, credentials: { secret: "password" } } as never,
    2,
    null,
    { name: "Unfinished", email: "unfinished@example.invalid", password: "secret" } as never,
  );
  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes("secret"), false);
  assert.equal(serialized.includes("password"), false);
  assert.equal(
    setupPayloadSchema.parse(JSON.parse(serialized).payload).studentAccount.name,
    "Unfinished",
  );
  assert.equal(snapshot.payload.draft.students[0].from, "");
});
test("recovery preserves command identities and the original reviewed time across midnight", () => {
  const at = "2026-10-13T00:00:00.000Z";
  const draft = newCohortSetup("UTC", at);
  Object.assign(draft, {
    name: "Recover",
    languageCode: "ENG",
    amount: "100",
    start: "2026-10-15",
    end: "2026-10-30",
  });
  Object.assign(draft.timetables[0], { subject: "Speaking", days: [4] });
  const original = buildCohortSetupCommands(draft, at);
  const recovered = setupPayloadSchema.parse(
    JSON.parse(JSON.stringify(setupSnapshot(draft, 4, at, { name: "", email: "" }).payload)),
  );
  assert.deepEqual(buildCohortSetupCommands(recovered.draft, recovered.reviewedAt!), original);
});
test("autosaves are serialized and coalesce intervening edits without losing the latest step", async () => {
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const writes: number[] = [];
  const queue = createSetupSaveQueue<number>(async (value) => {
    writes.push(value);
    if (value === 1) await blocked;
  });
  queue.enqueue(1);
  const flushing = queue.flush();
  queue.enqueue(2);
  queue.enqueue(3);
  release();
  await flushing;
  assert.deepEqual(writes, [1, 3]);
});
test("a failed request retains newer edits for retry and stop prevents draft resurrection", async () => {
  let reject!: (reason: Error) => void;
  const failed = new Promise<void>((_, rejectRequest) => {
    reject = rejectRequest;
  });
  const writes: number[] = [];
  const queue = createSetupSaveQueue<number>(async (value) => {
    writes.push(value);
    if (value === 1) await failed;
  });
  queue.enqueue(1);
  const flushing = queue.flush();
  queue.enqueue(2);
  reject(new Error("Offline"));
  await assert.rejects(flushing, /Offline/);
  await queue.flush();
  assert.deepEqual(writes, [1, 2]);
  queue.enqueue(3);
  queue.stop();
  await queue.flush();
  queue.enqueue(4);
  await queue.flush();
  assert.deepEqual(writes, [1, 2]);
});

test("scoring choices survive draft recovery and older drafts default to all enabled", () => {
  const draft = newCohortSetup("UTC");
  draft.learningFeatures = { classwork: false, homework: true, attendance: false, exams: false };
  const snapshot = setupSnapshot(draft, 0, null, { name: "", email: "" });
  assert.deepEqual(
    setupPayloadSchema.parse(JSON.parse(JSON.stringify(snapshot.payload))).draft.learningFeatures,
    draft.learningFeatures,
  );
  const legacy = JSON.parse(JSON.stringify(snapshot.payload));
  delete legacy.draft.learningFeatures;
  assert.deepEqual(setupPayloadSchema.parse(legacy).draft.learningFeatures, {
    classwork: true,
    homework: true,
    attendance: true,
    exams: true,
  });
});

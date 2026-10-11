import test from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Command } from "./domain.ts";
import { commandsAfterErasure } from "./erasure.ts";

test("erasure removes stale cohort and record commands while retaining unrelated draft changes", () => {
  const state = emptyState();
  state.sessions.push({ id: "owned-lesson", courseId: "erase" } as never);
  state.events.push({ id: "owned-receipt", legs: [{ courseId: "erase" }] } as never);
  const command = (id: string, type: string, data = {}, courseId?: string): Command => ({
    id,
    type,
    data,
    courseId,
    reason: "Draft",
  });
  const commands = [
    command("a", "course.edit", {}, "erase"),
    command("b", "course.create", { id: "erase" }),
    command("c", "session.outcome", { id: "owned-lesson" }),
    command("d", "obligation.invoice", { ids: ["owned-lesson"] }),
    command("e", "credit.transfer", { toCourseId: "erase" }, "keep"),
    command("f", "receipt.refund", { id: "owned-receipt" }),
    command("g", "course.edit", { name: "Other" }, "keep"),
    command("h", "resource.set", { id: "room" }),
  ];
  const before = structuredClone(commands);
  assert.deepEqual(commandsAfterErasure(commands, state, "erase"), commands.slice(-2));
  assert.deepEqual(commands, before, "Cleanup never mutates the current draft");
});

test("a shared receipt draft preserves other allocations and updates its amount", () => {
  const commands: Command[] = [
    {
      id: "receipt",
      type: "receipt.record",
      courseId: "erase",
      reason: "Shared payment",
      data: {
        amount: 300,
        currency: "AED",
        legs: [
          { courseId: "erase", studentId: "student", amount: 100, currency: "AED" },
          { courseId: "keep", studentId: "student", amount: 200, currency: "AED" },
        ],
      },
    },
  ];
  const result = commandsAfterErasure(commands, emptyState(), "erase");
  assert.equal(result[0].courseId, undefined);
  assert.equal(result[0].data.amount, 200);
  assert.deepEqual(result[0].data.legs, [commands[0].data.legs[1]]);
  assert.equal(commands[0].data.amount, 300);
});

test("an exclusive receipt draft is removed", () => {
  const commands: Command[] = [
    {
      id: "receipt",
      type: "receipt.record",
      reason: "Payment",
      data: { legs: [{ courseId: "erase", amount: 100 }] },
    },
  ];
  assert.deepEqual(commandsAfterErasure(commands, emptyState(), "erase"), []);
});

import test from "node:test";
import assert from "node:assert/strict";
import type { Command } from "./domain.ts";
import { prepareDraftCommands } from "./drafts.ts";

const commands: Command[] = [
  {
    id: "edit",
    type: "plan.set",
    courseId: "course",
    reason: "Correct schedule",
    data: { from: "2026-01-01" },
  },
  { id: "create", type: "course.create", reason: "Create", data: { name: "New" } },
];

test("draft-level historical confirmation marks cohort changes without mutating the draft", () => {
  const prepared = prepareDraftCommands(commands, true);
  assert.equal(prepared[0].data.historical, true);
  assert.equal(prepared[1].data.historical, undefined);
  assert.equal(commands[0].data.historical, undefined);
});

test("draft commands remain unchanged when historical correction is not enabled", () => {
  assert.equal(prepareDraftCommands(commands, false), commands);
});

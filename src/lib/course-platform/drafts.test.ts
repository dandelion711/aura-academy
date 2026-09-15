import test from "node:test";
import assert from "node:assert/strict";
import type { Command } from "./domain.ts";
import {
  isHistoricalCorrectionError,
  prepareDraftCommands,
  removeHistoricalCorrections,
} from "./drafts.ts";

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

test("saved drafts cannot silently retain historical authorization", () => {
  const authorized = prepareDraftCommands(commands, true);
  const stripped = removeHistoricalCorrections(authorized);
  assert.equal(stripped[0].data.historical, undefined);
  assert.equal(authorized[0].data.historical, true);
  assert.equal(stripped[1], authorized[1]);
});

test("historical review errors are recognized without hiding unrelated errors", () => {
  assert.equal(
    isHistoricalCorrectionError(
      new Error("This lesson has started. Review this as a historical correction"),
    ),
    true,
  );
  assert.equal(isHistoricalCorrectionError(new Error("This period is closed")), false);
  assert.equal(isHistoricalCorrectionError("historical correction"), false);
});

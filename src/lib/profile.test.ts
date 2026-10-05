import assert from "node:assert/strict";
import { test } from "node:test";
import { localDateString, normalizeProfileInput } from "./profile.ts";

test("profile input trims names and preserves date-only values or removes the date", () => {
  assert.deepEqual(normalizeProfileInput({ name: "  Alex Kim  ", birthDate: "2000-02-29" }), {
    name: "Alex Kim",
    birthDate: "2000-02-29",
  });
  assert.deepEqual(normalizeProfileInput({ name: "Alex", birthDate: "" }), {
    name: "Alex",
    birthDate: null,
  });
  assert.equal(localDateString(new Date(2026, 0, 2, 23)), "2026-01-02");
});

test("profile input rejects blank names, invalid calendar dates and future dates", () => {
  assert.throws(() => normalizeProfileInput({ name: "  ", birthDate: "" }), /Name is required/);
  assert.throws(
    () => normalizeProfileInput({ name: "a".repeat(201), birthDate: "" }),
    /at most 200/,
  );
  for (const birthDate of ["2001-02-29", "2000-13-01", "03/02/2000", "0000-01-01"]) {
    assert.throws(() => normalizeProfileInput({ name: "Alex", birthDate }), /valid birth date/);
  }
  assert.throws(
    () => normalizeProfileInput({ name: "Alex", birthDate: "2026-10-07" }, "2026-10-06"),
    /future/,
  );
});

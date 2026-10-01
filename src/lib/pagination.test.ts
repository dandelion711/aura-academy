import { test } from "node:test";
import assert from "node:assert/strict";
import { allRows } from "./pagination.ts";
test("performance histories longer than the API page size are fully read", async () => {
  const rows = Array.from({ length: 1234 }, (_, id) => ({ id }));
  const ranges: number[] = [];
  const result = await allRows({
    range: async (from, to) => {
      ranges.push(from);
      return { data: rows.slice(from, to + 1), error: null };
    },
  });
  assert.deepEqual(result.data, rows);
  assert.deepEqual(ranges, [0, 500, 1000]);
});
test("a later page error does not return a deceptively complete partial history", async () => {
  const result = await allRows({
    range: async (from) =>
      from === 0 ? { data: Array(500).fill(1), error: null } : { data: null, error: "network" },
  });
  assert.deepEqual(result, { data: null, error: "network" });
});

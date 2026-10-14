import assert from "node:assert/strict";
import test from "node:test";
import { readDeployment, waitForDeployment } from "./deployment.mjs";

const expected = "a".repeat(40);
const previous = "b".repeat(40);

test("waits for the pushed commit instead of auditing the previous release", async () => {
  let reads = 0;
  const result = await waitForDeployment({
    expectedCommit: expected,
    read: async () => ({ commit: ++reads === 1 ? previous : expected }),
    sleep: async () => {},
    log: () => {},
  });
  assert.equal(reads, 2);
  assert.equal(result.status, "matched");
  assert.equal(result.deployed.commit, expected);
});

test("a failed deployment preserves the observed release without claiming it matches", async () => {
  const result = await waitForDeployment({
    expectedCommit: expected,
    read: async () => ({ commit: previous }),
    deploymentFailure: async () => "Cloudflare build failed",
  });
  assert.equal(result.status, "deployment-failed");
  assert.equal(result.deployed.commit, previous);
});

test("timeout does not attribute a superseded release to the pushed commit", async () => {
  const result = await waitForDeployment({
    expectedCommit: expected,
    timeoutMs: 0,
    read: async () => ({ commit: previous }),
  });
  assert.equal(result.status, "deployment-timeout");
  assert.equal(result.deployed.commit, previous);
});

test("manual and branch audits record the current production commit", async () => {
  const result = await waitForDeployment({ read: async () => ({ commit: previous }) });
  assert.equal(result.status, "current-production");
  assert.equal(result.deployed.commit, previous);
});

test("missing build information is explicitly unverified", async () => {
  const result = await waitForDeployment({
    read: async () => {
      throw new Error("No build information");
    },
  });
  assert.equal(result.status, "unverified");
  assert.equal(result.deployed, null);
});

test("build information bypasses caches and rejects invalid commit data", async () => {
  let observed;
  const fetcher = async (url, options) => {
    observed = { url, options };
    return { ok: true, json: async () => ({ commit: expected }) };
  };
  const result = await readDeployment("https://example.com", fetcher);
  assert.equal(result.commit, expected);
  assert.equal(observed.url.pathname, "/build-info.json");
  assert.ok(observed.url.searchParams.get("lhci"));
  assert.equal(observed.options.headers["Cache-Control"], "no-cache");
  await assert.rejects(
    readDeployment("https://example.com", async () => ({
      ok: true,
      json: async () => ({ commit: "not-a-commit" }),
    })),
    /no valid commit/,
  );
});

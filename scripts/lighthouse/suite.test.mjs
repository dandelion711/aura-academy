import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { profileEnvironment, runSuite } from "./suite.mjs";

test("each collector receives only its account credentials, public receives none", () => {
  const env = {
    LHCI_EMAIL: "stale",
    LHCI_PASSWORD: "stale",
    LHCI_STUDENT_EMAIL: "student",
    LHCI_STUDENT_PASSWORD: "student-pass",
    LHCI_ADMIN_EMAIL: "admin",
    LHCI_ADMIN_PASSWORD: "admin-pass",
  };
  const publicEnv = profileEnvironment(env, "public");
  assert.equal(publicEnv.LHCI_EMAIL, undefined);
  assert.equal(publicEnv.LHCI_PASSWORD, undefined);
  const studentEnv = profileEnvironment(env, "student");
  assert.equal(studentEnv.LHCI_EMAIL, "student");
  assert.equal(studentEnv.LHCI_PASSWORD, "student-pass");
  for (const child of [publicEnv, studentEnv]) {
    assert.equal(child.LHCI_ADMIN_PASSWORD, undefined);
    assert.equal(child.LHCI_STUDENT_PASSWORD, undefined);
    assert.equal(child.LHCI_COMBINED, "1");
  }
  assert.equal(publicEnv.LHCI_SKIP_DEPLOYMENT_WAIT, undefined);
  assert.equal(studentEnv.LHCI_SKIP_DEPLOYMENT_WAIT, "1");
});

test("all roles run despite a failure, stale scores are removed, other devices are retained", async () => {
  const root = mkdtempSync(join(tmpdir(), "aura-lighthouse-suite-"));
  try {
    for (const device of ["mobile", "desktop"]) {
      mkdirSync(join(root, "admin", device), { recursive: true });
      writeFileSync(join(root, "admin", device, "summary.json"), "stale");
    }
    const seen = [];
    const results = await runSuite({
      root,
      env: { LHCI_DEVICE: "mobile" },
      run: async (profile) => {
        seen.push(profile);
        assert.equal(existsSync(join(root, "admin", "mobile", "summary.json")), false);
        if (profile === "student") throw new Error("Synthetic collection error");
        return 0;
      },
    });
    assert.deepEqual(seen, ["public", "student", "teacher", "admin"]);
    assert.equal(results[1].status, 1);
    assert.equal(results[3].status, 0);
    assert.deepEqual(JSON.parse(readFileSync(join(root, "suite-mobile.json"), "utf8")), results);
    assert.equal(readFileSync(join(root, "admin", "desktop", "summary.json"), "utf8"), "stale");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

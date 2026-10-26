import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { credentials, verifyProfile } = require("./auth.cjs");

function config(profile) {
  return JSON.parse(
    execFileSync(
      process.execPath,
      ["-e", "console.log(JSON.stringify(require('./lighthouserc.cjs').ci))"],
      {
        env: { ...process.env, LHCI_PROFILE: profile, LHCI_DEVICE: "desktop" },
        encoding: "utf8",
      },
    ),
  );
}

test("public audits exclude marketing pages and remain signed out", () => {
  const { collect, upload } = config("public");
  assert.deepEqual(
    collect.url.map((url) => new URL(url).pathname),
    ["/", "/login"],
  );
  assert.equal(collect.puppeteerScript, undefined);
  assert.equal(collect.settings.disableStorageReset, undefined);
  assert.equal(upload.outputDir, "lighthouse-reports/public/desktop");
});

test("each portal role has isolated reports, preserved login, and no SEO assertion", () => {
  for (const role of ["student", "teacher", "admin"]) {
    const { collect, upload, assert: assertions } = config(role);
    assert.deepEqual(
      collect.url.map((url) => new URL(url).pathname),
      ["/portal", "/certificates"],
    );
    assert.equal(collect.puppeteerScript, "./scripts/lighthouse/auth.cjs");
    assert.equal(collect.settings.disableStorageReset, true);
    assert.ok(!collect.settings.onlyCategories.includes("seo"));
    assert.equal(assertions.assertions["categories:seo"], undefined);
    assert.equal(upload.outputDir, `lighthouse-reports/${role}/desktop`);
  }
});

test("missing credentials fail early and keep diagnostics out of the workflow summary", () => {
  const directory = mkdtempSync(join(tmpdir(), "aura-lhci-preflight-"));
  try {
    const workflowSummary = join(directory, "workflow-summary.md");
    const testSummary = join(directory, "test-summary.md");
    const existingSummary = "Existing workflow summary\n";
    writeFileSync(workflowSummary, existingSummary);
    // Simulate the inherited Actions file without touching the runner's actual summary.
    const workflowEnvironment = { ...process.env, GITHUB_STEP_SUMMARY: workflowSummary };
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./run.mjs", import.meta.url))],
      {
        cwd: directory,
        env: {
          ...workflowEnvironment,
          // This intentionally failing audit owns only its temporary diagnostic output.
          GITHUB_STEP_SUMMARY: testSummary,
          LHCI_PROFILE: "student",
          LHCI_DEVICE: "desktop",
          LHCI_EMAIL: "",
          LHCI_PASSWORD: "",
        },
        encoding: "utf8",
        timeout: 5000,
      },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /LHCI_STUDENT_EMAIL/);
    assert.match(result.stderr, /not-started/);
    assert.match(readFileSync(testSummary, "utf8"), /Missing student audit credentials/);
    assert.equal(readFileSync(workflowSummary, "utf8"), existingSummary);
    const combined = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./run.mjs", import.meta.url))],
      {
        cwd: directory,
        env: {
          ...workflowEnvironment,
          LHCI_COMBINED: "1",
          LHCI_PROFILE: "student",
          LHCI_DEVICE: "desktop",
          LHCI_EMAIL: "",
          LHCI_PASSWORD: "",
        },
        encoding: "utf8",
        timeout: 5000,
      },
    );
    assert.equal(combined.status, 1);
    assert.equal(
      readFileSync(workflowSummary, "utf8"),
      existingSummary,
      "Combined runs leave a single job summary for the overview publisher",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("authentication requires credentials and a real browser, and verifies the database role", () => {
  assert.throws(
    () => credentials({ LHCI_PROFILE: "teacher" }),
    /Missing teacher audit credentials/,
  );
  assert.throws(
    () =>
      credentials({
        LHCI_PROFILE: "teacher",
        LHCI_EMAIL: "teacher@example.invalid",
        LHCI_PASSWORD: "secret",
      }),
    /CHROME_PATH/,
  );
  const expected = { role: "teacher", email: "teacher@example.invalid" };
  const profile = { id: "test-id", role: "teacher", email: expected.email, status: "active" };
  assert.doesNotThrow(() => verifyProfile(profile, expected));
  for (const change of [
    { role: "student" },
    { status: "paused" },
    { email: "other@example.invalid" },
  ]) {
    assert.throws(
      () => verifyProfile({ ...profile, ...change }, expected),
      /expected email and role/,
    );
  }
});

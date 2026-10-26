import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, cpSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { buildOverview, overviewMarkdown, overviewCsv } from "./overview.mjs";
import { categories } from "./summary.mjs";

const commit = "a".repeat(40);
const profiles = {
  public: ["/", "/login"],
  student: ["/portal", "/certificates"],
  teacher: ["/portal", "/certificates"],
  admin: ["/portal", "/certificates"],
};
function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), "aura-lighthouse-overview-"));
  const update = (profile, device, change) => {
    const path = join(root, profile, device, "summary.json");
    const summary = JSON.parse(readFileSync(path, "utf8"));
    change(summary);
    writeFileSync(path, JSON.stringify(summary));
  };
  try {
    for (const device of ["mobile", "desktop"]) {
      writeFileSync(
        join(root, `suite-${device}.json`),
        JSON.stringify(Object.keys(profiles).map((profile) => ({ profile, device, status: 0 }))),
      );
      for (const [profile, paths] of Object.entries(profiles)) {
        const audited = categories.filter((category) => profile === "public" || category !== "seo");
        const directory = join(root, profile, device);
        mkdirSync(directory, { recursive: true });
        writeFileSync(
          join(directory, "summary.json"),
          JSON.stringify({
            profile,
            device,
            baseUrl: "https://aura-academy.uk",
            triggerCommit: commit,
            numberOfRuns: 3,
            categories: audited,
            deployment: { status: "matched", deployed: { commit } },
            deploymentAfter: { commit },
            issues: [],
            pages: paths.map((path) => ({
              url: `https://aura-academy.uk${path}`,
              finalUrls: [`https://aura-academy.uk${path === "/" ? "/login" : path}`],
              runs: 3,
              scores: Object.fromEntries(audited.map((category) => [category, 100])),
              warnings: [],
            })),
          }),
        );
      }
    }
    return run({ root, update });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("one overview covers all 16 page/device checks, with private SEO omitted", () =>
  fixture(({ root }) => {
    const result = buildOverview(root, { triggerCommit: commit, expectedCommit: commit });
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.counts, { failed: 0, warning: 0, passed: 16 });
    assert.equal(result.rows.filter((row) => row.path === "/certificates").length, 6);
    assert.ok(
      result.rows.filter((row) => row.profile !== "public").every((row) => row.scores.seo === null),
    );
    const markdown = overviewMarkdown(result);
    assert.match(markdown, /0 failed.*0 need attention.*16 passed/);
    assert.match(markdown, /\/ → \/login/);
    assert.match(markdown, /\| admin \| \/certificates \| desktop \|/);
    assert.equal(overviewCsv(result).trim().split("\n").length, 17);
  }));

test("low scores are prominent warnings and never hidden by an all-user average", () =>
  fixture(({ root, update }) => {
    update("teacher", "mobile", (summary) => {
      summary.pages[1].scores.performance = 67;
    });
    const result = buildOverview(root);
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.counts, { failed: 0, warning: 1, passed: 15 });
    const markdown = overviewMarkdown(result);
    assert.match(markdown, /teacher \/ mobile \/certificates.*Performance \*\*67\*\*/);
    assert.match(markdown, /\*\*⚠️ 67\*\*/);
  }));

test("missing files, malformed JSON, absent receipts and failed tooling cannot look healthy", () =>
  fixture(({ root }) => {
    rmSync(join(root, "admin", "desktop", "summary.json"));
    writeFileSync(join(root, "teacher", "mobile", "summary.json"), "not-json");
    rmSync(join(root, "suite-desktop.json"));
    const result = buildOverview(root, { verification: "failure" });
    assert.ok(result.issues.some((issue) => issue.includes("tooling checks: failure")));
    assert.equal(
      result.rows.find((row) => row.profile === "admin" && row.device === "desktop").status,
      "failed",
    );
    assert.ok(
      result.rows.filter((row) => row.device === "desktop").every((row) => row.status === "failed"),
    );
    assert.match(overviewMarkdown(result), /❌ Missing/);
  }));

test("perfect scores cannot conceal wrong destinations, incomplete runs or missing scores", () =>
  fixture(({ root, update }) => {
    update("student", "mobile", (summary) => {
      summary.pages[1].finalUrls = ["https://aura-academy.uk/portal"];
    });
    update("admin", "desktop", (summary) => {
      summary.pages[0].runs = 2;
      summary.pages[1].scores.performance = null;
    });
    const result = buildOverview(root);
    assert.ok(result.issues.some((issue) => issue.includes("unexpected destination")));
    assert.ok(result.issues.some((issue) => issue.includes("runs are incomplete")));
    assert.ok(result.issues.some((issue) => issue.includes("Performance score unavailable")));
  }));

test("one overview cannot combine deployments or accept a different triggering commit", () =>
  fixture(({ root, update }) => {
    update("student", "desktop", (summary) => {
      summary.deployment.deployed.commit = "b".repeat(40);
      summary.deploymentAfter.commit = "b".repeat(40);
      summary.triggerCommit = "c".repeat(40);
    });
    const result = buildOverview(root, { triggerCommit: commit, expectedCommit: commit });
    assert.ok(result.issues.some((issue) => issue.includes("multiple releases")));
    assert.ok(result.issues.some((issue) => issue.includes("different workflow commit")));
    assert.ok(result.rows.every((row) => row.status === "failed"));
  }));

test("duplicated pages, a failed collector and invalid destination data remain failures", () =>
  fixture(({ root, update }) => {
    update("student", "mobile", (summary) => {
      summary.pages[1] = summary.pages[0];
    });
    update("teacher", "desktop", (summary) => {
      summary.pages[1].finalUrls = null;
    });
    const receipt = JSON.parse(readFileSync(join(root, "suite-mobile.json"), "utf8"));
    receipt.find((entry) => entry.profile === "admin").status = 1;
    writeFileSync(join(root, "suite-mobile.json"), JSON.stringify(receipt));
    const result = buildOverview(root);
    assert.ok(result.issues.some((issue) => issue.includes("No unique report for /certificates")));
    assert.ok(
      result.rows
        .filter((row) => row.profile === "admin" && row.device === "mobile")
        .every((row) => row.status === "failed"),
    );
    assert.doesNotThrow(() => overviewMarkdown(result));
  }));

test("failed-job reruns select each device's newest artifact without mixing files", () =>
  fixture(({ root, update }) => {
    const downloads = join(root, "downloads");
    for (const device of ["mobile", "desktop"]) {
      const artifact = join(downloads, `lighthouse-${device}-${commit}-1`);
      mkdirSync(artifact, { recursive: true });
      cpSync(join(root, `suite-${device}.json`), join(artifact, `suite-${device}.json`));
      for (const profile of Object.keys(profiles))
        cpSync(join(root, profile), join(artifact, profile), { recursive: true });
    }
    update("student", "mobile", (summary) => {
      summary.pages[1].scores.performance = 65;
    });
    const mobile = join(downloads, `lighthouse-mobile-${commit}-2`);
    mkdirSync(mobile, { recursive: true });
    cpSync(join(root, "suite-mobile.json"), join(mobile, "suite-mobile.json"));
    for (const profile of Object.keys(profiles))
      cpSync(join(root, profile), join(mobile, profile), { recursive: true });
    let result = buildOverview(downloads, { triggerCommit: commit });
    assert.deepEqual(result.counts, { failed: 0, warning: 1, passed: 15 });
    assert.equal(
      result.rows.find(
        (row) =>
          row.profile === "student" && row.device === "mobile" && row.path === "/certificates",
      ).scores.performance,
      65,
    );
    // An incomplete newest attempt must fail instead of falling back to older good scores.
    rmSync(join(mobile, "admin", "mobile", "summary.json"));
    result = buildOverview(downloads, { triggerCommit: commit });
    assert.equal(
      result.rows.find((row) => row.profile === "admin" && row.device === "mobile").status,
      "failed",
    );
  }));

test("tooling failures get a failure banner even when all stored scores are perfect", () =>
  fixture(({ root }) => {
    const result = buildOverview(root, { verification: "failure" });
    assert.ok(result.issues.length);
    assert.match(overviewMarkdown(result), /❌ Audit incomplete or unverified/);
  }));

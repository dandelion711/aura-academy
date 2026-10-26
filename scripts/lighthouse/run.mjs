import { spawn } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { cloudflareBuildFailure, readDeployment, waitForDeployment } from "./deployment.mjs";
import { summarizeReports, summaryMarkdown } from "./summary.mjs";

const require = createRequire(import.meta.url);
const config = require("../../lighthouserc.cjs").ci;
const device = process.env.LHCI_DEVICE || "mobile";
const profile = process.env.LHCI_PROFILE || "public";
const categories = config.collect.settings.onlyCategories;
const baseUrl = new URL(config.collect.url[0]).origin;
const outputDir = config.upload.outputDir;
const expectedCommit = process.env.EXPECTED_DEPLOYMENT_COMMIT || null;
const combined = process.env.LHCI_COMBINED === "1";
// Each invocation owns one profile/device's reports.
rmSync(outputDir, { recursive: true, force: true });
mkdirSync(outputDir, { recursive: true });

if (profile !== "public") {
  try {
    require("./auth.cjs").credentials();
  } catch (error) {
    const summary = {
      device,
      profile,
      categories,
      numberOfRuns: config.collect.numberOfRuns,
      baseUrl,
      deployment: { status: "not-started" },
      pages: [],
      issues: [error.message],
      finishedAt: new Date().toISOString(),
    };
    const markdown = summaryMarkdown(summary);
    writeFileSync(join(outputDir, "summary.json"), JSON.stringify(summary, null, 2));
    writeFileSync(join(outputDir, "summary.md"), markdown);
    if (process.env.GITHUB_STEP_SUMMARY && !combined)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
    console.error(markdown);
    process.exit(1);
  }
}

const deployment = await waitForDeployment({
  baseUrl,
  expectedCommit,
  deploymentFailure: () => cloudflareBuildFailure(),
  // The device suite waits for deployment once, then rechecks before each role.
  ...(process.env.LHCI_SKIP_DEPLOYMENT_WAIT === "1" ? { timeoutMs: 0 } : {}),
});
const startedAt = new Date().toISOString();
writeFileSync(join(outputDir, "deployment.json"), JSON.stringify(deployment, null, 2));

async function lhci(command) {
  const cli = require.resolve("@lhci/cli/src/cli.js");
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, command, "--config=./lighthouserc.cjs"], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    for (const [stream, destination] of [
      [child.stdout, process.stdout],
      [child.stderr, process.stderr],
    ]) {
      stream.on("data", (chunk) => {
        destination.write(chunk);
        appendFileSync(join(outputDir, `${command}.log`), chunk);
      });
    }
    child.on("error", (error) => {
      appendFileSync(join(outputDir, `${command}.log`), error.message);
      resolve(1);
    });
    child.on("close", (code) => resolve(code ?? 1));
  });
}

const collectStatus = await lhci("collect");
// Export partial reports too, so a collection failure still leaves diagnostic evidence.
const uploadStatus = await lhci("upload");
const assertStatus = collectStatus === 0 ? await lhci("assert") : null;
const manifestPath = join(outputDir, "manifest.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : [];
const reports = manifest.map((entry) => JSON.parse(readFileSync(entry.jsonPath, "utf8")));
const { pages, issues } = summarizeReports(
  reports,
  config.collect.url,
  config.collect.numberOfRuns,
  categories,
);
if (collectStatus !== 0) issues.push("Lighthouse collection failed. See collect.log.");
if (uploadStatus !== 0) issues.push("Lighthouse report export failed. See upload.log.");
if (assertStatus !== null && assertStatus !== 0) issues.push("Lighthouse assertions failed.");
if (!["matched", "current-production"].includes(deployment.status)) {
  issues.push("The audited production release could not be verified. See deployment.json.");
}
let deploymentAfter = null;
try {
  deploymentAfter = await readDeployment(baseUrl);
  if (deployment.deployed && deploymentAfter.commit !== deployment.deployed.commit) {
    issues.push(
      "Production changed during the audit. These scores may cover more than one release.",
    );
  }
} catch (error) {
  issues.push(`Production release could not be verified at audit end: ${error.message}`);
}
const summary = {
  device,
  profile,
  categories,
  numberOfRuns: config.collect.numberOfRuns,
  baseUrl,
  triggerCommit: process.env.GITHUB_SHA || null,
  triggerRef: process.env.GITHUB_REF || null,
  event: process.env.GITHUB_EVENT_NAME || "local",
  startedAt,
  finishedAt: new Date().toISOString(),
  deployment,
  deploymentAfter,
  pages,
  issues,
};
// Use relative filenames so downloaded manifests remain portable.
for (const entry of manifest) {
  entry.htmlPath = basename(entry.htmlPath);
  entry.jsonPath = basename(entry.jsonPath);
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
writeFileSync(join(outputDir, "summary.json"), JSON.stringify(summary, null, 2));
const markdown = summaryMarkdown(summary);
writeFileSync(join(outputDir, "summary.md"), markdown);
const csv = [
  ["URL", "Final URLs", "Profile", "Device", ...categories, "Runs", "Deployed commit"],
  ...pages.map((page) => [
    page.url,
    page.finalUrls.join(" "),
    profile,
    device,
    ...categories.map((category) => page.scores[category] ?? ""),
    page.runs,
    deployment.deployed?.commit || "",
  ]),
]
  .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
  .join("\n");
writeFileSync(join(outputDir, "scores.csv"), csv + "\n");
if (process.env.GITHUB_STEP_SUMMARY && !combined)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
console.log(markdown);
if (process.env.GITHUB_ACTIONS && !combined) {
  for (const page of pages) {
    for (const category of page.warnings) {
      console.log(
        `::warning title=Lighthouse ${device}::${page.url}: ${category} ${page.scores[category]}`,
      );
    }
  }
}
if (issues.length) process.exitCode = 1;

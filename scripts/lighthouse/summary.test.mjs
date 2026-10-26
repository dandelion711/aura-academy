import assert from "node:assert/strict";
import test from "node:test";
import { categories, summarizeReports, summaryMarkdown } from "./summary.mjs";

const url = "https://example.com/";
const report = (score) => ({
  requestedUrl: url,
  categories: Object.fromEntries(categories.map((category) => [category, { score }])),
});

test("reports median scores instead of a lucky or unusually slow run", () => {
  const summary = summarizeReports([report(0.9), report(1), report(0.1)], [url], 3);
  assert.equal(summary.pages[0].scores.performance, 90);
  assert.deepEqual(summary.pages[0].warnings, ["accessibility", "best-practices"]);
  assert.deepEqual(summary.issues, []);
});

test("missing pages, missing scores, and browser errors cannot produce a healthy report", () => {
  const broken = report(1);
  broken.categories.seo.score = null;
  broken.runtimeError = { message: "Chrome could not load the page" };
  broken.audits = { "http-status-code": { score: 0 } };
  const summary = summarizeReports([broken], [url, "https://example.com/courses"], 3);
  assert.equal(summary.pages[0].scores.seo, null);
  assert.equal(summary.pages[1].runs, 0);
  assert.ok(summary.issues.some((issue) => issue.includes("expected 3 reports")));
  assert.ok(summary.issues.some((issue) => issue.includes("Chrome could not load")));
  assert.ok(summary.issues.some((issue) => issue.includes("HTTP status")));
});

test("zero is a real score rather than a missing score", () => {
  const summary = summarizeReports([report(0)], [url], 1);
  assert.equal(summary.pages[0].scores.performance, 0);
  assert.equal(summary.pages[0].warnings.length, 4);
  assert.deepEqual(summary.issues, []);
});

test("redirected entry URLs identify the actual page that was measured", () => {
  const redirected = { ...report(1), finalDisplayedUrl: "https://example.com/login" };
  const summary = summarizeReports([redirected], [url], 1);
  assert.deepEqual(summary.pages[0].finalUrls, ["https://example.com/login"]);
  const markdown = summaryMarkdown({
    ...summary,
    device: "mobile",
    baseUrl: url,
    deployment: { status: "current-production" },
  });
  assert.match(markdown, /\/ → \/login/);
});

test("the visible summary distinguishes trigger and deployed commits and exposes failures", () => {
  const summary = {
    ...summarizeReports([report(1)], [url], 1),
    device: "mobile",
    baseUrl: url,
    triggerCommit: "a".repeat(40),
    finishedAt: "2026-10-14T00:00:00.000Z",
    deployment: {
      status: "deployment-failed",
      deployed: { commit: "b".repeat(40) },
      reason: "Cloudflare build failed",
    },
  };
  const markdown = summaryMarkdown(summary);
  assert.match(markdown, /deployment-failed/);
  assert.ok(markdown.includes(summary.triggerCommit));
  assert.ok(markdown.includes(summary.deployment.deployed.commit));
  assert.match(markdown, /Cloudflare build failed/);
});

test("perfect scores from an unexpected final destination fail the audit", () => {
  for (const path of ["/portal", "/certificates"]) {
    const portal = `https://example.com${path}`;
    for (const finalDisplayedUrl of [
      "https://example.com/login",
      "https://other.example/portal",
      "https://example.com/unexpected",
    ]) {
      const summary = summarizeReports(
        [{ ...report(1), requestedUrl: portal, finalDisplayedUrl }],
        [portal],
        1,
      );
      assert.ok(summary.issues.some((issue) => issue.includes("refusing login-page scores")));
    }
  }
});

test("private portal reports have no missing SEO scores or misleading SEO warnings", () => {
  const portal = "https://example.com/portal";
  const privateCategories = categories.filter((category) => category !== "seo");
  const run = { ...report(1), requestedUrl: portal, finalDisplayedUrl: portal };
  delete run.categories.seo;
  const summary = summarizeReports([run], [portal], 1, privateCategories);
  assert.deepEqual(summary.issues, []);
  assert.deepEqual(summary.pages[0].warnings, []);
  const markdown = summaryMarkdown({
    ...summary,
    profile: "teacher",
    categories: privateCategories,
    device: "desktop",
    deployment: { status: "matched" },
  });
  assert.match(markdown, /teacher \/ desktop/);
  assert.doesNotMatch(markdown, /\| SEO \|/);
  assert.match(markdown, /SEO is omitted/);
});

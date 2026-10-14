export const categories = ["performance", "accessibility", "best-practices", "seo"];
export const thresholds = { performance: 90, accessibility: 95, "best-practices": 95, seo: 90 };

export function summarizeReports(reports, urls, numberOfRuns) {
  const issues = [];
  const pages = urls.map((url) => {
    const runs = reports.filter((report) => report.requestedUrl === url);
    if (runs.length !== numberOfRuns) {
      issues.push(`${url}: expected ${numberOfRuns} reports, received ${runs.length}.`);
    }
    for (const run of runs) {
      if (run.runtimeError) issues.push(`${url}: ${run.runtimeError.message}`);
      if (run.audits?.["http-status-code"]?.score === 0) {
        issues.push(`${url}: the page returned an unsuccessful HTTP status.`);
      }
    }
    const scores = Object.fromEntries(
      categories.map((category) => {
        const values = runs.map((run) => run.categories?.[category]?.score);
        if (
          !values.length ||
          values.some((score) => typeof score !== "number" || !Number.isFinite(score))
        ) {
          issues.push(`${url}: ${category} has no complete score.`);
          return [category, null];
        }
        values.sort((a, b) => a - b);
        const middle = Math.floor(values.length / 2);
        const median =
          values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
        return [category, Math.round(median * 100)];
      }),
    );
    const warnings = categories.filter(
      (category) => scores[category] !== null && scores[category] < thresholds[category],
    );
    const finalUrls = [
      ...new Set(runs.map((run) => run.finalDisplayedUrl || run.finalUrl || run.requestedUrl)),
    ];
    return { url, finalUrls, runs: runs.length, scores, warnings };
  });
  return { pages, issues };
}

export function summaryMarkdown(summary) {
  const { device, deployment, pages, issues } = summary;
  const lines = [
    `## Lighthouse — ${device}`,
    "",
    `Site: ${summary.baseUrl}`,
    `Trigger commit: \`${summary.triggerCommit || "local run"}\``,
    `Deployed commit at audit start: \`${deployment.deployed?.commit || "unverified"}\``,
    `Deployment verification: **${deployment.status}**`,
    `Audit finished: ${summary.finishedAt}`,
    "",
    "Scores are the median of the runs for each page. ⚠ marks a score below the configured target.",
    "",
    "| Page | Performance | Accessibility | Best Practices | SEO | Runs |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const page of pages) {
    const scores = categories.map((category) => {
      const score = page.scores[category];
      return score === null
        ? "Unavailable"
        : `${score}${page.warnings.includes(category) ? " ⚠" : ""}`;
    });
    const path = new URL(page.url).pathname;
    const finalPaths = page.finalUrls.map((url) => new URL(url).pathname);
    const label = finalPaths.some((finalPath) => finalPath !== path)
      ? `${path} → ${[...new Set(finalPaths)].join(", ")}`
      : path;
    lines.push(`| ${label} | ${scores.join(" | ")} | ${page.runs} |`);
  }
  if (deployment.reason) lines.push("", `Deployment note: ${deployment.reason}`);
  if (issues.length) lines.push("", "Audit issues:", "", ...issues.map((issue) => `- ${issue}`));
  lines.push(
    "",
    "Download this run's Lighthouse artifact to open the full `.report.html` files. JSON, CSV,",
    "deployment metadata, and command logs are included. Artifacts are retained for 90 days.",
    "",
    "Targets: Performance 90, Accessibility 95, Best Practices 95, SEO 90. Low scores produce",
    "warnings; collection errors and unverified production releases fail the audit job.",
    "",
    "These audits cover public pages and the signed-out login page. They do not sign in to",
    "student, teacher, or administrator accounts.",
    "",
  );
  return lines.join("\n");
}

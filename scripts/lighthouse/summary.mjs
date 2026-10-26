export const categories = ["performance", "accessibility", "best-practices", "seo"];
export const thresholds = { performance: 90, accessibility: 95, "best-practices": 95, seo: 90 };

export function summarizeReports(reports, urls, numberOfRuns, auditedCategories = categories) {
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
      const requested = new URL(url);
      if (["/portal", "/certificates"].includes(requested.pathname)) {
        const final = new URL(run.finalDisplayedUrl || run.finalUrl || run.requestedUrl);
        if (final.origin !== requested.origin || final.pathname !== requested.pathname) {
          issues.push(
            `${url}: the authenticated portal redirected away; refusing login-page scores.`,
          );
        }
      }
    }
    const scores = Object.fromEntries(
      auditedCategories.map((category) => {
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
    const warnings = auditedCategories.filter(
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
  const auditedCategories = summary.categories ?? categories;
  const labels = {
    performance: "Performance",
    accessibility: "Accessibility",
    "best-practices": "Best Practices",
    seo: "SEO",
  };
  const lines = [
    `## Lighthouse — ${summary.profile || "public"} / ${device}`,
    "",
    `Site: ${summary.baseUrl}`,
    `Trigger commit: \`${summary.triggerCommit || "local run"}\``,
    `Deployed commit at audit start: \`${deployment.deployed?.commit || "unverified"}\``,
    `Deployment verification: **${deployment.status}**`,
    `Audit finished: ${summary.finishedAt}`,
    "",
    "Scores are the median of the runs for each page. ⚠ marks a score below the configured target.",
    "",
    `| Page | ${auditedCategories.map((category) => labels[category]).join(" | ")} | Runs |`,
    `| --- | ${auditedCategories.map(() => "---:").join(" | ")} | ---: |`,
  ];
  for (const page of pages) {
    const scores = auditedCategories.map((category) => {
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
    `Targets: ${auditedCategories.map((category) => `${labels[category]} ${thresholds[category]}`).join(", ")}. Low scores produce`,
    "warnings; collection errors and unverified production releases fail the audit job.",
    "",
    summary.profile && summary.profile !== "public"
      ? `These audits sign in as ${summary.profile} and measure the learning and certificate portals. SEO is omitted because private pages use noindex.`
      : "The public profile measures / and /login with a signed-out browser.",
    "",
  );
  return lines.join("\n");
}

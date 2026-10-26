import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { categories, thresholds } from "./summary.mjs";

const { profiles, devices } = createRequire(import.meta.url)("./profiles.cjs");
const labels = {
  performance: "Performance",
  accessibility: "Accessibility",
  "best-practices": "Best practices",
  seo: "SEO",
};
const escape = (value) =>
  String(value)
    .replaceAll("|", "&#124;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\r\n]+/g, " ");
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

// Failed-job reruns retain successful device artifacts from an earlier attempt.
// Select the newest attempt per device, never merge overlapping files arbitrarily.
function deviceReports(root, device, triggerCommit) {
  let entries = [];
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch {
    return root;
  }
  const candidates = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({
      name: entry.name,
      match: /^lighthouse-(mobile|desktop)-([a-f0-9]{40})-(\d+)$/.exec(entry.name),
    }))
    .filter(
      ({ match }) => match && match[1] === device && (!triggerCommit || match[2] === triggerCommit),
    )
    .sort((a, b) => Number(b.match[3]) - Number(a.match[3]));
  return candidates.length ? join(root, candidates[0].name) : root;
}

export function buildOverview(
  root,
  {
    baseUrl = "https://aura-academy.uk",
    triggerCommit = null,
    expectedCommit = null,
    verification = "success",
    runUrl = null,
  } = {},
) {
  const rows = [];
  const issues = [];
  const commits = new Set();
  if (verification !== "success") issues.push(`Audit tooling checks: ${verification}.`);
  for (const device of devices) {
    const deviceRoot = deviceReports(root, device, triggerCommit);
    let receipt;
    try {
      receipt = readJson(join(deviceRoot, `suite-${device}.json`));
    } catch {
      /* Missing receipts fail every affected profile below. */
    }
    for (const [profile, paths] of Object.entries(profiles)) {
      const context = `${profile} / ${device}`;
      const errors = [];
      let summary;
      try {
        summary = readJson(join(deviceRoot, profile, device, "summary.json"));
        if (
          summary.profile !== profile ||
          summary.device !== device ||
          summary.baseUrl !== new URL(baseUrl).origin ||
          !Array.isArray(summary.pages) ||
          !Array.isArray(summary.issues)
        )
          throw new Error("Invalid summary");
      } catch {
        summary = null;
        errors.push("Report is missing or unreadable.");
      }
      const completed = Array.isArray(receipt)
        ? receipt.filter((item) => item?.profile === profile && item.device === device)
        : [];
      if (completed.length !== 1 || completed[0].status !== 0)
        errors.push("Collection did not complete successfully.");
      if (summary) {
        errors.push(...summary.issues);
        const deployed = summary.deployment?.deployed?.commit;
        if (
          !["matched", "current-production"].includes(summary.deployment?.status) ||
          !/^[a-f0-9]{40}$/.test(deployed || "")
        )
          errors.push("Production release is unverified.");
        if (typeof deployed === "string" && /^[a-f0-9]{40}$/.test(deployed)) commits.add(deployed);
        if (summary.deploymentAfter?.commit !== deployed)
          errors.push("Production release changed or could not be checked after collection.");
        if (triggerCommit && summary.triggerCommit !== triggerCommit)
          errors.push("Report belongs to a different workflow commit.");
        if (expectedCommit && deployed !== expectedCommit)
          errors.push("The pushed commit was not deployed.");
        if (summary.pages.length !== paths.length)
          errors.push("Page coverage is incomplete or duplicated.");
        const expectedCategories =
          profile === "public" ? categories : categories.filter((category) => category !== "seo");
        if (JSON.stringify(summary.categories) !== JSON.stringify(expectedCategories))
          errors.push("Audit categories do not match the profile.");
      }
      for (const path of paths) {
        const url = new URL(path, baseUrl).href;
        const pages = summary?.pages.filter((page) => page?.url === url) ?? [];
        const page = pages.length === 1 ? pages[0] : null;
        const failures = [...errors];
        if (!page) failures.push(`No unique report for ${path}.`);
        if (
          page &&
          (!Number.isInteger(page.runs) ||
            page.runs < 1 ||
            page.runs !== (summary.numberOfRuns ?? 3))
        )
          failures.push("Audit runs are incomplete.");
        if (
          page &&
          (!Array.isArray(page.finalUrls) ||
            !page.finalUrls.length ||
            page.finalUrls.some((finalUrl) => {
              try {
                const final = new URL(finalUrl);
                return (
                  final.origin !== new URL(baseUrl).origin ||
                  (path !== "/" && final.pathname !== path) ||
                  (path === "/" && !["/", "/login"].includes(final.pathname))
                );
              } catch {
                return true;
              }
            }))
        )
          failures.push("Audit finished at an unexpected destination.");
        const scores = {};
        const warnings = [];
        for (const category of categories) {
          if (profile !== "public" && category === "seo") {
            scores[category] = null;
            continue;
          }
          const score = page?.scores?.[category];
          scores[category] =
            typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= 100
              ? score
              : null;
          if (scores[category] === null) failures.push(`${labels[category]} score unavailable.`);
          else if (score < thresholds[category]) warnings.push(category);
        }
        const unique = [...new Set(failures)];
        const status = unique.length ? "failed" : warnings.length ? "warning" : "passed";
        const row = {
          profile,
          device,
          path,
          url,
          finalUrls: Array.isArray(page?.finalUrls) ? page.finalUrls : [],
          scores,
          warnings,
          status,
          issues: unique,
          runs: page?.runs ?? 0,
          deployedCommit: summary?.deployment?.deployed?.commit ?? null,
        };
        rows.push(row);
        issues.push(...unique.map((issue) => `${context} ${path}: ${issue}`));
      }
    }
  }
  if (commits.size > 1) {
    issues.unshift(
      "Production changed between audit groups. This overview covers multiple releases.",
    );
    for (const row of rows) {
      row.status = "failed";
      row.issues.push("Results span multiple production releases.");
    }
  }
  return {
    triggerCommit,
    runUrl,
    rows,
    issues: [...new Set(issues)],
    deployedCommits: [...commits],
    counts: Object.fromEntries(
      ["failed", "warning", "passed"].map((status) => [
        status,
        rows.filter((row) => row.status === status).length,
      ]),
    ),
  };
}

export function overviewMarkdown(overview) {
  const { counts, rows, issues } = overview;
  const lines = [
    "# Lighthouse audit overview",
    "",
    issues.length
      ? "**❌ Audit incomplete or unverified**"
      : counts.warning
        ? "**⚠️ Scores below target**"
        : "**✅ All audit checks passed**",
    "",
    `**❌ ${counts.failed} failed · ⚠️ ${counts.warning} need attention · ✅ ${counts.passed} passed**`,
    "",
    `Coverage: ${rows.length} page/device checks across public, student, teacher, and administrator views.`,
    `Trigger commit: \`${overview.triggerCommit || "local run"}\``,
    `Audited production: ${overview.deployedCommits.map((commit) => `\`${commit}\``).join(", ") || "**unverified**"}`,
    "",
  ];
  if (issues.length)
    lines.push("## Failures", "", ...issues.map((issue) => `- ❌ ${escape(issue)}`), "");
  const warnings = rows.filter((row) => row.warnings.length);
  if (warnings.length)
    lines.push(
      "## Warnings",
      "",
      ...warnings.map(
        (row) =>
          `- ⚠️ **${row.profile} / ${row.device} ${row.path}** — ${row.warnings.map((category) => `${labels[category]} **${row.scores[category]}** (target ${thresholds[category]})`).join("; ")}`,
      ),
      "",
    );
  lines.push(
    "## All results",
    "",
    "| Status | Account | Page | Device | Performance | Accessibility | Best practices | SEO | Runs |",
    "| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |",
  );
  for (const row of rows) {
    const scores = categories.map((category) => {
      if (row.profile !== "public" && category === "seo") return "—";
      const score = row.scores[category];
      return score === null
        ? "❌ Missing"
        : row.warnings.includes(category)
          ? `**⚠️ ${score}**`
          : String(score);
    });
    const finalPaths = [
      ...new Set(
        row.finalUrls.map((url) => {
          try {
            return new URL(url).pathname;
          } catch {
            return "invalid";
          }
        }),
      ),
    ];
    const page = finalPaths.some((path) => path !== row.path)
      ? `${row.path} → ${finalPaths.join(", ")}`
      : row.path;
    lines.push(
      `| ${{ failed: "❌ Failed", warning: "⚠️ Warning", passed: "✅ Passed" }[row.status]} | ${row.profile} | ${escape(page)} | ${row.device} | ${scores.join(" | ")} | ${row.runs} |`,
    );
  }
  lines.push(
    "",
    "Scores are medians of repeated audits. Targets: Performance 90, Accessibility 95, Best practices 95, SEO 90.",
    "SEO is omitted for authenticated learning and certificate portals because these pages use noindex.",
    "Low scores warn; missing reports, collection errors, and unverified or mixed releases fail the overview.",
    "",
    overview.runUrl
      ? `[Download detailed device reports and the combined overview](${overview.runUrl}#artifacts).`
      : "Detailed HTML/JSON reports remain grouped by account and device in lighthouse-reports/.",
    "Artifacts are retained for 90 days. Each device archive contains separate public/student/teacher/admin folders.",
    "",
  );
  return lines.join("\n");
}

export function overviewCsv(overview) {
  return (
    [
      [
        "Status",
        "Account",
        "Page",
        "Device",
        ...categories,
        "Runs",
        "Warnings",
        "Issues",
        "Deployed commit",
      ],
      ...overview.rows.map((row) => [
        row.status,
        row.profile,
        row.path,
        row.device,
        ...categories.map((category) => row.scores[category] ?? ""),
        row.runs,
        row.warnings.join("; "),
        row.issues.join("; "),
        row.deployedCommit ?? "",
      ]),
    ]
      .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
      .join("\n") + "\n"
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2] || "lighthouse-reports";
  const output = process.argv[3] || "lighthouse-overview";
  const overview = buildOverview(root, {
    baseUrl: process.env.LIGHTHOUSE_BASE_URL || "https://aura-academy.uk",
    triggerCommit: process.env.GITHUB_SHA || null,
    expectedCommit: process.env.EXPECTED_DEPLOYMENT_COMMIT || null,
    verification: process.env.LIGHTHOUSE_VERIFY_RESULT || "success",
    runUrl:
      process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
        ? `${process.env.GITHUB_SERVER_URL || "https://github.com"}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
        : null,
  });
  mkdirSync(output, { recursive: true });
  const markdown = overviewMarkdown(overview);
  writeFileSync(join(output, "summary.md"), markdown);
  writeFileSync(join(output, "summary.json"), JSON.stringify(overview, null, 2));
  writeFileSync(join(output, "scores.csv"), overviewCsv(overview));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  console.log(markdown);
  if (process.env.GITHUB_ACTIONS) {
    if (overview.issues.length)
      console.log(
        "::error title=Lighthouse audit incomplete::See the consolidated audit overview for failures.",
      );
    if (overview.counts.warning)
      console.log(
        `::warning title=Lighthouse scores below target::${overview.counts.warning} checks need attention. See the consolidated audit overview.`,
      );
  }
  if (overview.issues.length) process.exitCode = 1;
}

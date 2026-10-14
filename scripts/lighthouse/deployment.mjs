import { setTimeout as delay } from "node:timers/promises";

export async function readDeployment(baseUrl, fetcher = fetch) {
  const url = new URL("/build-info.json", baseUrl);
  url.searchParams.set("lhci", String(Date.now()));
  const response = await fetcher(url, {
    headers: { "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Build information returned HTTP ${response.status}`);
  const data = await response.json();
  if (!/^[a-f0-9]{40}$/.test(data.commit || "")) {
    throw new Error("Production build information has no valid commit SHA");
  }
  return data;
}

export async function waitForDeployment({
  baseUrl,
  expectedCommit,
  timeoutMs = 15 * 60_000,
  intervalMs = 15_000,
  read = () => readDeployment(baseUrl),
  deploymentFailure = async () => null,
  sleep = delay,
  now = Date.now,
  log = console.log,
}) {
  const deadline = now() + timeoutMs;
  let deployed = null;
  let lastError = null;
  do {
    try {
      deployed = await read();
      lastError = null;
      if (!expectedCommit || deployed.commit === expectedCommit) {
        return { status: expectedCommit ? "matched" : "current-production", deployed };
      }
    } catch (error) {
      lastError = error.message;
      if (!expectedCommit) return { status: "unverified", deployed: null, reason: lastError };
    }
    const failure = await deploymentFailure();
    if (failure) return { status: "deployment-failed", deployed, reason: failure };
    if (now() >= deadline) break;
    log(`Waiting for production commit ${expectedCommit.slice(0, 8)}…`);
    await sleep(Math.min(intervalMs, Math.max(0, deadline - now())));
  } while (now() <= deadline);
  return {
    status: "deployment-timeout",
    deployed,
    reason: lastError || "The pushed commit did not become live within 15 minutes.",
  };
}

export async function cloudflareBuildFailure(env = process.env) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPOSITORY || !env.GITHUB_SHA) return null;
  try {
    const response = await fetch(
      `https://api.github.com/repos/${env.GITHUB_REPOSITORY}/commits/${env.GITHUB_SHA}/check-runs?per_page=100`,
      {
        headers: {
          Authorization: `Bearer ${env.GITHUB_TOKEN}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) return null;
    const data = await response.json();
    const check = data.check_runs
      .filter((item) => item.name === "Workers Builds: aura-academy")
      .sort((a, b) => b.id - a.id)[0];
    if (
      check?.status === "completed" &&
      ["failure", "cancelled", "timed_out", "action_required"].includes(check.conclusion)
    ) {
      return `Cloudflare build ${check.conclusion}. ${check.details_url || ""}`;
    }
  } catch {
    // The deployed commit is authoritative; a transient GitHub API failure can be retried.
  }
  return null;
}

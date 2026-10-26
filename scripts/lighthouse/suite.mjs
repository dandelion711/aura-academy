import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { profiles, devices } = createRequire(import.meta.url)("./profiles.cjs");

export function profileEnvironment(env, profile) {
  const child = { ...env, LHCI_PROFILE: profile, LHCI_COMBINED: "1" };
  delete child.LHCI_EMAIL;
  delete child.LHCI_PASSWORD;
  for (const role of Object.keys(profiles).filter((role) => role !== "public")) {
    for (const field of ["EMAIL", "PASSWORD"]) delete child[`LHCI_${role.toUpperCase()}_${field}`];
  }
  if (profile !== "public") {
    child.LHCI_EMAIL = env[`LHCI_${profile.toUpperCase()}_EMAIL`] || "";
    child.LHCI_PASSWORD = env[`LHCI_${profile.toUpperCase()}_PASSWORD`] || "";
  }
  if (profile !== "public") child.LHCI_SKIP_DEPLOYMENT_WAIT = "1";
  else delete child.LHCI_SKIP_DEPLOYMENT_WAIT;
  return child;
}

function runProfile(_profile, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL("./run.mjs", import.meta.url))], {
      env,
      stdio: "inherit",
    });
    child.on("error", () => resolve(1));
    child.on("close", (code) => resolve(code ?? 1));
  });
}

export async function runSuite({
  env = process.env,
  run = runProfile,
  root = "lighthouse-reports",
} = {}) {
  const device = env.LHCI_DEVICE || "mobile";
  if (!devices.includes(device)) throw new Error("Unknown LHCI_DEVICE");
  const results = [];
  // A killed or failed collection must never reuse an old profile's scores.
  for (const profile of Object.keys(profiles))
    rmSync(join(root, profile, device), { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  for (const profile of Object.keys(profiles)) {
    console.log(`::group::${profile} / ${device}`);
    let status;
    try {
      status = await run(profile, profileEnvironment({ ...env, LHCI_DEVICE: device }, profile));
    } catch {
      status = 1;
    } finally {
      console.log("::endgroup::");
    }
    results.push({ profile, device, status });
    writeFileSync(join(root, `suite-${device}.json`), JSON.stringify(results, null, 2));
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const results = await runSuite();
  if (results.some((result) => result.status !== 0)) process.exitCode = 1;
}

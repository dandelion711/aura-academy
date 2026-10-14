import { execFileSync } from "node:child_process";
import type { Plugin } from "vite";

/** Identify the actual live release before collecting production Lighthouse results. */
export function buildInfoPlugin(): Plugin {
  return {
    name: "aura-build-info",
    generateBundle() {
      if (this.environment.name !== "client") return;
      const commit =
        process.env.WORKERS_CI_COMMIT_SHA ||
        process.env.GITHUB_SHA ||
        execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
      if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error("Invalid build commit SHA");
      this.emitFile({
        type: "asset",
        fileName: "build-info.json",
        source: JSON.stringify({ commit, builtAt: new Date().toISOString() }),
      });
    },
  };
}

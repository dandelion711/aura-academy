import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

/** Both hosting adapters and secure local development use the same push handlers. */
export function pwaPlugin(): Plugin {
  return {
    name: "aura-pwa",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split("?")[0] !== "/sw.js") return next();
        const source = readFileSync(new URL("./service-worker.js", import.meta.url), "utf8");
        response.setHeader("Content-Type", "application/javascript");
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Service-Worker-Allowed", "/");
        response.end(
          source
            .replace(
              "__AURA_VERSION__",
              JSON.stringify(
                "dev-" + createHash("sha256").update(source).digest("hex").slice(0, 12),
              ),
            )
            .replace("__AURA_ASSETS__", "[]")
            .replace("__AURA_DEVELOPMENT__", "true"),
        );
      });
    },
    generateBundle(_options, bundle) {
      if (this.environment.name !== "client") return;
      const source = readFileSync(new URL("./service-worker.js", import.meta.url), "utf8");
      const assets = Object.keys(bundle)
        .filter(
          (name) =>
            /\.(?:js|css|woff2?)$/.test(name) ||
            /^assets\/(?:student-waves-|aura-university-(?:logo|icon)-|mascot-(?:loading|home-screen|lean-greet)-).*\.(?:avif|webp|png)$/.test(
              name,
            ),
        )
        .map((name) => `/${name}`)
        .sort();
      // Include all outputs, including images, in the release identity.
      const version = createHash("sha256")
        .update(source + JSON.stringify(Object.keys(bundle).sort()))
        .update(readFileSync("public/offline.html"))
        .update(readFileSync("public/manifest.webmanifest"));
      for (const name of [
        "icon-192.png",
        "icon-512.png",
        "icon-maskable-512.png",
        "apple-touch-icon.png",
        "badge.png",
      ])
        version.update(readFileSync(`public/pwa/${name}`));
      const release = version.digest("hex").slice(0, 16);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: source
          .replace("__AURA_VERSION__", JSON.stringify(release))
          .replace("__AURA_ASSETS__", JSON.stringify(assets))
          .replace("__AURA_DEVELOPMENT__", "false"),
      });
    },
  };
}

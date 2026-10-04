import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { nitro } from "nitro/vite";
import { localHttps } from "./scripts/pwa/local-https";
import { pwaPlugin } from "./scripts/pwa/plugin";

// The wrapper still provides TanStack, React, Tailwind, aliases and VITE_* values.
// Only this build replaces the Cloudflare adapter with a standalone Node server.
export default defineConfig({
  cloudflare: false,
  vite: { server: localHttps() },
  plugins: [
    pwaPlugin(),
    nitro({
      preset: "node-server",
      routeRules: {
        "/sw.js": {
          headers: {
            "cache-control": "no-cache",
            "service-worker-allowed": "/",
            "x-content-type-options": "nosniff",
          },
        },
        "/manifest.webmanifest": { headers: { "cache-control": "no-cache" } },
        "/offline.html": { headers: { "cache-control": "no-cache" } },
      },
    }),
  ],
});

// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { localHttps } from "./scripts/pwa/local-https";
import { pwaPlugin } from "./scripts/pwa/plugin";
import { buildInfoPlugin } from "./scripts/build-info";

export default defineConfig({
  plugins: [pwaPlugin(), buildInfoPlugin()],
  vite: { server: localHttps() },
});

import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { nitro } from "nitro/vite";

// The wrapper still provides TanStack, React, Tailwind, aliases and VITE_* values.
// Only this build replaces the Cloudflare adapter with a standalone Node server.
export default defineConfig({
  cloudflare: false,
  plugins: [nitro({ preset: "node-server" })],
});

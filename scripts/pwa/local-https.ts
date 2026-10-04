import { readFileSync } from "node:fs";
import type { ServerOptions } from "vite";

/** Opt-in trusted TLS for testing an installed PWA on another device. */
export function localHttps(): ServerOptions {
  const certPath = process.env.AURA_HTTPS_CERT;
  const keyPath = process.env.AURA_HTTPS_KEY;
  if (!certPath && !keyPath) return {};
  if (!certPath || !keyPath)
    throw new Error("Set both AURA_HTTPS_CERT and AURA_HTTPS_KEY for local HTTPS.");
  return { https: { cert: readFileSync(certPath), key: readFileSync(keyPath) } };
}

import type { Session } from "@supabase/supabase-js";

const retryKey = "aura-pwa-handoff-retry";
const credential = /^[A-Za-z0-9_-]{43}$/;
export function isInstalledWindow() {
  if (typeof window === "undefined") return false;
  return (
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone) ||
    ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"].some(
      (mode) => window.matchMedia(`(display-mode: ${mode})`).matches,
    )
  );
}

export function createPwaHandoffClient(options: {
  auth: {
    getSession: () => Promise<{ data: { session: Session | null }; error: Error | null }>;
    setSession: (tokens: {
      access_token: string;
      refresh_token: string;
    }) => Promise<{ data: { session: Session | null }; error: Error | null }>;
  };
  installed?: () => boolean;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  fetch?: typeof fetch;
}) {
  const send = options.fetch ?? fetch;
  const installed = options.installed ?? isInstalledWindow;
  const storage = () => options.storage ?? window.localStorage;
  let generation = 0;
  let bootstrap: Promise<Session | null> | null = null;
  let preparation: Promise<string> | null = null;
  const requests = new Set<AbortController>();
  async function request(action: string, extra: Record<string, string> = {}, token?: string) {
    const controller = new AbortController();
    requests.add(controller);
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await send("/api/pwa-handoff", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action, ...extra }),
      });
      const result = await response.json();
      if (!response.ok || result.error)
        throw new Error("Your sign-in could not be restored. Reconnect and try again.");
      return result;
    } finally {
      clearTimeout(timeout);
      requests.delete(controller);
    }
  }
  async function savedSession() {
    const { data, error } = await options.auth.getSession();
    if (error) throw error;
    return data.session;
  }
  return {
    async cancel() {
      generation++;
      const outstanding = [bootstrap, preparation];
      // A remount must start a new generation instead of sharing the cancelled
      // restoration's null result and mistaking it for missing credentials.
      bootstrap = null;
      preparation = null;
      requests.forEach((controller) => controller.abort());
      await Promise.allSettled(outstanding);
    },
    prepare(): Promise<string> {
      if (preparation) return preparation;
      const current = generation;
      const operation = (async () => {
        const session = await savedSession();
        if (!session || current !== generation) throw new Error("Sign-in is unavailable.");
        const result = await request("prepare", {}, session.access_token);
        if (current !== generation || result.state !== "ready")
          throw new Error("Your sign-in could not be prepared for installation. Try again.");
        // A second request proves that the HttpOnly cookie was actually saved.
        const check = await request("status", {}, session.access_token);
        if (current !== generation || check.state !== "ready")
          throw new Error("Allow cookies to keep your sign-in when installing Aura.");
        return result.expires_at as string;
      })().finally(() => {
        if (preparation === operation) preparation = null;
      });
      preparation = operation;
      return operation;
    },
    restore(): Promise<Session | null> {
      if (bootstrap) return bootstrap;
      const current = generation;
      const operation = (async () => {
        const existing = await savedSession();
        if (existing || !installed() || current !== generation) return existing;
        let retrySecret = storage().getItem(retryKey);
        if (!retrySecret || !credential.test(retrySecret)) {
          retrySecret = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/, "");
          storage().setItem(retryKey, retrySecret);
          if (storage().getItem(retryKey) !== retrySecret)
            throw new Error("Allow storage to keep your Aura sign-in.");
        }
        const result = await request("redeem", { retrySecret });
        if (current !== generation) return null;
        if (["missing", "used", "unavailable", "invalid"].includes(result.state)) {
          storage().removeItem(retryKey);
          return null;
        }
        if (
          result.state !== "complete" ||
          !result.session?.access_token ||
          !result.session?.refresh_token
        )
          throw new Error("Your sign-in could not be restored. Try again in a moment.");
        // Another tab or a manual login may have established a session meanwhile.
        const newer = await savedSession();
        if (newer || current !== generation) return newer;
        const { data, error } = await options.auth.setSession(result.session);
        if (error || !data.session)
          throw error ?? new Error("Your sign-in could not be saved. Try again.");
        // Never erase the cookie before the SDK saves the session. Replaying a
        // lost response uses the same retry secret and encrypted server receipt.
        await request("ack").catch(() => {});
        storage().removeItem(retryKey);
        return current === generation ? data.session : null;
      })().finally(() => {
        if (bootstrap === operation) bootstrap = null;
      });
      bootstrap = operation;
      return operation;
    },
    async revoke() {
      try {
        const session = await savedSession();
        if (session) await request("revoke", {}, session.access_token);
      } finally {
        // The cookie itself authorizes invalidating only its own pending grant,
        // including when an expired source session cannot refresh at logout.
        await request("invalidate").catch(() => {});
        await request("ack").catch(() => {});
        storage().removeItem(retryKey);
      }
    },
  };
}

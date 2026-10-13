export type TokenPair = { access_token: string; refresh_token: string };
export type HandoffRecord = {
  state: string;
  user_id?: string;
  expires_at?: string;
  claim_id?: string;
  receipt?: string;
};
export type HandoffServices = {
  authenticate: (authorization: string) => Promise<{ user: string; source: string } | null>;
  manage: (action: string, args: Record<string, string>) => Promise<HandoffRecord>;
  mint: (user: string) => Promise<TokenPair & { session_id: string }>;
  discard: (accessToken: string) => Promise<void>;
  seal: (tokens: TokenPair) => Promise<string>;
  open: (receipt: string) => Promise<TokenPair>;
};
const credential = /^[A-Za-z0-9_-]{43}$/;
export async function hashCredential(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function newCredential() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function createHandoffHandler(services: HandoffServices) {
  return async (request: Request) => {
    const respond = (value: unknown, status = 200) =>
      Response.json(value, {
        status,
        headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
      });
    // No CORS: the app's same-origin server route owns the first-party cookie.
    if (request.method !== "POST") return respond({ error: "method_not_allowed" }, 405);
    try {
      const text = await request.text();
      if (text.length > 2048) return respond({ error: "invalid_request" }, 400);
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return respond({ error: "invalid_request" }, 400);
      }
      if (!body || typeof body !== "object" || Array.isArray(body))
        return respond({ error: "invalid_request" }, 400);
      const token =
        typeof body.token === "string" && credential.test(body.token) ? body.token : null;
      if (body.action === "invalidate") {
        if (!token) return respond({ state: "missing" });
        // Possession allows revoking this credential only, never issuing a
        // session or selecting another account. Needed for expired-session logout.
        await services.manage("invalidate", { p_hash: await hashCredential(token) });
        return respond({ state: "revoked" });
      }
      if (["prepare", "status", "revoke"].includes(body.action)) {
        const actor = await services.authenticate(request.headers.get("Authorization") ?? "");
        if (!actor) return respond({ error: "authentication_required" }, 401);
        const owner = { p_user: actor.user, p_source: actor.source };
        if (body.action === "revoke") {
          await services.manage("revoke", {
            ...owner,
            ...(token ? { p_hash: await hashCredential(token) } : {}),
          });
          return respond({ state: "revoked" });
        }
        if (token) {
          const existing = await services.manage("status", {
            ...owner,
            p_hash: await hashCredential(token),
          });
          if (existing.state === "ready")
            return respond({ ...existing, ...(body.action === "prepare" ? { token } : {}) });
        }
        if (body.action === "status") return respond({ state: "missing" });
        const next = newCredential();
        const record = await services.manage("issue", {
          ...owner,
          p_hash: await hashCredential(next),
        });
        return respond({ ...record, ...(record.state === "ready" ? { token: next } : {}) });
      }
      if (body.action !== "redeem" || !credential.test(body.retrySecret ?? ""))
        return respond({ error: "invalid_request" }, 400);
      if (!token) return respond({ state: "missing" });
      const args = {
        p_hash: await hashCredential(token),
        p_retry_hash: await hashCredential(body.retrySecret),
      };
      const record = await services.manage("claim", args);
      if (record.state === "complete" && record.receipt)
        return respond({ state: "complete", session: await services.open(record.receipt) });
      if (record.state !== "claimed" || !record.user_id || !record.claim_id)
        return respond({ state: record.state });
      let minted: (TokenPair & { session_id: string }) | undefined;
      try {
        minted = await services.mint(record.user_id);
        const receipt = await services.seal(minted);
        const saved = await services.manage("complete", {
          ...args,
          p_claim: record.claim_id,
          p_receipt: receipt,
          p_target: minted.session_id,
        });
        if (saved.state !== "complete") throw new Error("Handoff claim was cancelled");
        return respond({
          state: "complete",
          session: {
            access_token: minted.access_token,
            refresh_token: minted.refresh_token,
          },
        });
      } catch {
        if (minted) await services.discard(minted.access_token).catch(() => {});
        await services.manage("release", { ...args, p_claim: record.claim_id }).catch(() => {});
        return respond({ error: "temporarily_unavailable" }, 503);
      }
    } catch {
      return respond({ error: "temporarily_unavailable" }, 503);
    }
  };
}

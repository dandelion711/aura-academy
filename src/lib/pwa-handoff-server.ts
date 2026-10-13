const cookieName = "__Host-aura-pwa-handoff";
const credential = /^[A-Za-z0-9_-]{43}$/;
const productionOrigins = [
  "https://aura-academy.uk",
  "https://aura-academy.yaroslav-dolzhenkov.workers.dev",
];

/** A same-origin cookie bridge. Only the Supabase function has privileged credentials. */
export function createHandoffProxy(options: { url: string; key: string; fetch?: typeof fetch }) {
  const send = options.fetch ?? fetch;
  return async (request: Request) => {
    const headers = {
      "Cache-Control": "no-store",
      Vary: "Cookie, Origin",
      "Referrer-Policy": "no-referrer",
    };
    const respond = (body: unknown, status = 200, cookie?: string) =>
      Response.json(body, {
        status,
        headers: { ...headers, ...(cookie ? { "Set-Cookie": cookie } : {}) },
      });
    if (request.method !== "POST") return respond({ error: "method_not_allowed" }, 405);
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    // Gate cookie-authenticated exchanges against cross-site requests, including when
    // a hosting adapter supplies an internal URL behind the canonical HTTPS gateway.
    if (
      !origin ||
      (origin !== url.origin && !productionOrigins.includes(origin)) ||
      request.headers.get("Sec-Fetch-Site") === "cross-site" ||
      !request.headers.get("Content-Type")?.startsWith("application/json")
    )
      return respond({ error: "invalid_origin" }, 403);
    try {
      const text = await request.text();
      if (text.length > 1024) return respond({ error: "invalid_request" }, 400);
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return respond({ error: "invalid_request" }, 400);
      }
      if (
        !body ||
        typeof body !== "object" ||
        !["prepare", "status", "redeem", "revoke", "invalidate", "ack"].includes(body.action)
      )
        return respond({ error: "invalid_request" }, 400);
      const clear = `${cookieName}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax`;
      if (body.action === "ack") return respond({ state: "cleared" }, 200, clear);
      const cookie = request.headers
        .get("Cookie")
        ?.split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${cookieName}=`))
        ?.slice(cookieName.length + 1);
      const token = cookie && credential.test(cookie) ? cookie : undefined;
      if ((body.action === "redeem" || body.action === "status") && !token)
        return respond({ state: "missing" });
      if (body.action === "redeem" && !credential.test(body.retrySecret ?? ""))
        return respond({ error: "invalid_request" }, 400);
      if (!options.url || !options.key) return respond({ error: "temporarily_unavailable" }, 503);
      const upstream = await send(`${options.url}/functions/v1/pwa-session-handoff`, {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers: {
          apikey: options.key,
          "Content-Type": "application/json",
          ...(request.headers.has("Authorization")
            ? { Authorization: request.headers.get("Authorization")! }
            : {}),
        },
        body: JSON.stringify({
          action: body.action,
          token,
          ...(body.action === "redeem" ? { retrySecret: body.retrySecret } : {}),
        }),
      });
      const result = await upstream.json();
      if (!upstream.ok)
        return respond({ error: result.error ?? "temporarily_unavailable" }, upstream.status);
      if (
        body.action === "prepare" &&
        result.state === "ready" &&
        credential.test(result.token ?? "")
      ) {
        const lifetime = Math.min(
          86400,
          Math.floor((Date.parse(result.expires_at) - Date.now()) / 1000),
        );
        if (!(lifetime > 0)) return respond({ error: "temporarily_unavailable" }, 503);
        return respond(
          { state: "ready", expires_at: result.expires_at },
          200,
          `${cookieName}=${result.token}; Max-Age=${lifetime}; Path=/; Secure; HttpOnly; SameSite=Lax`,
        );
      }
      if (body.action === "redeem" && result.state === "complete")
        // Acknowledge only after setSession succeeds. A lost response must not
        // delete the only cookie with which the app can recover its receipt.
        return respond({ state: "complete", session: result.session });
      return respond({ state: result.state }, 200, body.action === "revoke" ? clear : undefined);
    } catch {
      return respond({ error: "temporarily_unavailable" }, 503);
    }
  };
}

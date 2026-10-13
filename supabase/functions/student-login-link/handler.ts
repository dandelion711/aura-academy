export type LinkState = "valid" | "expired" | "used" | "revoked" | "invalid" | "unavailable";
export type LinkResult = {
  state: LinkState;
  expires_at?: string;
  student_id?: string;
  display_name?: string;
};
export class LinkFailure extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}
export type LoginLinkServices = {
  authenticate: (authorization: string) => Promise<string | null>;
  issue: (
    actor: string,
    student: string,
    hash: string,
  ) => Promise<{ id: string; expires_at: string }>;
  issueTeacher?: LoginLinkServices["issue"];
  inspect: (hash: string) => Promise<LinkResult>;
  consume: (hash: string) => Promise<LinkResult>;
  revoke: (actor: string, id: string) => Promise<boolean>;
  session: (student: string) => Promise<{ access_token: string; refresh_token: string }>;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
export async function hashToken(token: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
export function createLoginLinkHandler(services: LoginLinkServices) {
  return async (request: Request): Promise<Response> => {
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    };
    const respond = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), { status, headers });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return respond({ error: "method_not_allowed" }, 405);
    try {
      const text = await request.text();
      if (text.length > 4096) return respond({ error: "invalid_request" }, 400);
      let body: Record<string, unknown>;
      try {
        body = JSON.parse(text);
      } catch {
        return respond({ error: "invalid_request" }, 400);
      }
      if (!body || typeof body !== "object" || Array.isArray(body))
        return respond({ error: "invalid_request" }, 400);
      if (body.action === "create" || body.action === "createTeacher" || body.action === "revoke") {
        const authorization = request.headers.get("Authorization");
        const actor = authorization ? await services.authenticate(authorization) : null;
        if (!actor) return respond({ error: "authentication_required" }, 401);
        const target =
          body.action === "create"
            ? body.studentId
            : body.action === "createTeacher"
              ? body.teacherId
              : body.id;
        if (typeof target !== "string" || !uuid.test(target))
          return respond({ error: "invalid_request" }, 400);
        if (body.action === "revoke")
          return respond({ revoked: await services.revoke(actor, target) });
        const token = newToken();
        const issue = body.action === "createTeacher" ? services.issueTeacher : services.issue;
        if (!issue) return respond({ error: "temporarily_unavailable" }, 503);
        const link = await issue(actor, target, await hashToken(token));
        return respond({ ...link, token }, 201);
      }
      if (body.action !== "inspect" && body.action !== "redeem")
        return respond({ error: "invalid_request" }, 400);
      if (typeof body.token !== "string" || !tokenPattern.test(body.token))
        return respond({ state: "invalid" });
      const hash = await hashToken(body.token);
      if (body.action === "inspect") {
        const result = await services.inspect(hash);
        // A valid credential may show the target's display name, never email,
        // account IDs or other profile fields. Terminal links show no name.
        const name =
          result.state === "valid" && typeof result.display_name === "string"
            ? result.display_name.trim().slice(0, 120)
            : "";
        return respond({
          state: result.state,
          ...(result.state === "valid" && result.expires_at
            ? { expires_at: result.expires_at }
            : {}),
          ...(name ? { display_name: name } : {}),
        });
      }
      const result = await services.consume(hash);
      if (result.state !== "valid" || !result.student_id) return respond({ state: result.state });
      // Fail closed after consumption. A lost/failed auth response must never
      // allow the same link to mint a second session; the admin can replace it.
      return respond({ state: "valid", session: await services.session(result.student_id) });
    } catch (error) {
      return error instanceof LinkFailure
        ? respond({ error: error.code }, error.status)
        : respond({ error: "temporarily_unavailable" }, 503);
    }
  };
}

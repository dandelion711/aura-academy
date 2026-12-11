import { calendarDocument, type CalendarEvent } from "./calendar.ts";

type Actor = { id: string; readOnly: boolean };
export type CalendarFeedServices = {
  signingKey: string;
  publicUrl: string;
  authenticate: (authorization: string) => Promise<Actor | null>;
  manage: (student: string, action: "status" | "enable" | "revoke") => Promise<string | null>;
  read: (feed: string) => Promise<CalendarEvent[] | null>;
};

const tokenPattern =
  /^v1\.([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.([a-f0-9]{64})$/;
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

async function signingKey(secret: string) {
  if (secret.length < 32) throw new Error("Calendar signing key is not configured");
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export function createCalendarFeedHandler(services: CalendarFeedServices) {
  return async (request: Request): Promise<Response> => {
    const headers = {
      "Cache-Control": "private, no-cache, must-revalidate",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
    };
    const respond = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...headers, "Cache-Control": "no-store", "Content-Type": "application/json" },
      });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      const key = await signingKey(services.signingKey);
      const base = new URL(services.publicUrl);
      if (base.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(base.hostname))
        throw new Error("Calendar feeds require HTTPS");
      const pathname = new URL(request.url).pathname;
      if (request.method === "GET" || request.method === "HEAD") {
        const token =
          pathname
            .split("/")
            .at(-1)
            ?.replace(/\.ics$/, "") ?? "";
        const match = tokenPattern.exec(token);
        if (!pathname.endsWith(".ics") || !match) return respond({ error: "feed_not_found" }, 404);
        const signature = Uint8Array.from(match[2].match(/../g)!, (byte) => parseInt(byte, 16));
        if (
          !(await crypto.subtle.verify(
            "HMAC",
            key,
            signature,
            encoder.encode(`aura/calendar/v1/${match[1]}`),
          ))
        )
          return respond({ error: "feed_not_found" }, 404);
        // Always authorize against live database state before honoring an ETag.
        const events = await services.read(match[1]);
        if (events === null) return respond({ error: "feed_not_found" }, 404);
        const document = calendarDocument(events);
        const etag = `"${hex(await crypto.subtle.digest("SHA-256", encoder.encode(document)))}"`;
        const calendarHeaders = {
          ...headers,
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": "inline",
          ETag: etag,
        };
        const candidates =
          request.headers
            .get("If-None-Match")
            ?.split(",")
            .map((value) => value.trim().replace(/^W\//, "")) ?? [];
        if (candidates.includes(etag) || candidates.includes("*"))
          return new Response(null, { status: 304, headers: calendarHeaders });
        return new Response(request.method === "HEAD" ? null : document, {
          headers: calendarHeaders,
        });
      }
      if (request.method !== "POST") return respond({ error: "method_not_allowed" }, 405);
      // Management is only accepted at the function root, never on a feed URL.
      // Supabase strips /functions/v1 before forwarding to the Edge runtime;
      // keep the public path valid for local serving and direct handler tests.
      const root = base.pathname.replace(/\/$/, "");
      const roots = [root, root.replace(/^\/functions\/v1(?=\/)/, "")];
      if (!roots.includes(pathname.replace(/\/$/, "")))
        return respond({ error: "feed_not_found" }, 404);
      const authorization = request.headers.get("Authorization") ?? "";
      const actor = /^Bearer\s+\S+$/i.test(authorization)
        ? await services.authenticate(authorization)
        : null;
      if (!actor) return respond({ error: "authentication_required" }, 401);
      const raw = await request.text();
      if (raw.length > 1024) return respond({ error: "invalid_request" }, 400);
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        return respond({ error: "invalid_request" }, 400);
      }
      if (
        !body ||
        typeof body !== "object" ||
        !("action" in body) ||
        typeof body.action !== "string" ||
        !["status", "enable", "revoke"].includes(body.action)
      )
        return respond({ error: "invalid_request" }, 400);
      const action = body.action as "status" | "enable" | "revoke";
      if (actor.readOnly && action !== "status") return respond({ error: "audit_read_only" }, 403);
      const id = await services.manage(actor.id, action);
      if (!id) return respond({ url: null });
      const signature = hex(
        await crypto.subtle.sign("HMAC", key, encoder.encode(`aura/calendar/v1/${id}`)),
      );
      return respond({ url: `${base.href.replace(/\/$/, "")}/v1.${id}.${signature}.ics` });
    } catch (error) {
      if (
        error instanceof Error &&
        ["student_required", "calendar_access_denied", "audit_read_only"].includes(error.message)
      )
        return respond({ error: error.message }, 403);
      // Never return a successful empty calendar on an upstream failure.
      return respond({ error: "temporarily_unavailable" }, 503);
    }
  };
}

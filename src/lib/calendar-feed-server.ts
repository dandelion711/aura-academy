const feedTokenPattern =
  /^v1\.[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[a-f0-9]{64}\.ics$/;

const forwardedHeaders = [
  "Content-Type",
  "Content-Disposition",
  "ETag",
  "Cache-Control",
  "Referrer-Policy",
  "X-Content-Type-Options",
] as const;

/** Proxies signed public calendar feed GET/HEAD requests to the Supabase Edge Function. */
export function createCalendarFeedProxy(options: { url: string; fetch?: typeof fetch }) {
  const send = options.fetch ?? fetch;
  return async (request: Request, token: string) => {
    const baseHeaders = {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    };
    const json = (body: unknown, status: number) =>
      Response.json(body, { status, headers: baseHeaders });

    if (request.method !== "GET" && request.method !== "HEAD")
      return json({ error: "method_not_allowed" }, 405);
    if (!feedTokenPattern.test(token)) return json({ error: "feed_not_found" }, 404);

    const baseUrl = options.url.trim().replace(/\/$/, "");
    if (!baseUrl) return json({ error: "temporarily_unavailable" }, 503);

    try {
      const headers = new Headers();
      const ifNoneMatch = request.headers.get("If-None-Match");
      if (ifNoneMatch) headers.set("If-None-Match", ifNoneMatch);

      const upstream = await send(`${baseUrl}/functions/v1/calendar-feed/${token}`, {
        method: request.method,
        headers,
        cache: "no-store",
      });

      const responseHeaders = new Headers(baseHeaders);
      for (const name of forwardedHeaders) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders.set(name, value);
      }

      if (upstream.status === 304 || request.method === "HEAD")
        return new Response(null, { status: upstream.status, headers: responseHeaders });

      return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
      });
    } catch {
      return json({ error: "temporarily_unavailable" }, 503);
    }
  };
}

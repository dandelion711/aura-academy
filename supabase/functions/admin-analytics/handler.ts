import {
  balances,
  normalizeCohortTimezones,
  type State,
} from "../../../src/lib/course-platform/domain.ts";
import {
  buildReport,
  validateQuery,
  type Person,
  type Rate,
} from "../../../src/lib/analytics/report.ts";

import { officialRupRate } from "../../../src/lib/analytics/rup.ts";

type Dependencies = {
  authorize: (authorization: string) => Promise<{ role: string; status: string } | null>;
  load: () => Promise<{ state: State; people: Person[] }>;
  rupRate?: (signal: AbortSignal) => Promise<Rate>;
  now?: () => string;
};
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export function createAnalyticsHandler(deps: Dependencies) {
  return async (request: Request) => {
    const reply = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405);
    const authorization = request.headers.get("Authorization");
    if (!authorization) return reply({ error: "Sign in to continue." }, 401);
    try {
      // Always check the current profile before reading privileged financial data.
      const profile = await deps.authorize(authorization);
      if (!profile) return reply({ error: "Sign in to continue." }, 401);
      if (profile.role !== "admin" || profile.status !== "active")
        return reply({ error: "Analytics is available to active administrators." }, 403);
      let query;
      try {
        const body = await request.text();
        if (body.length > 4096) return reply({ error: "This request is too large." }, 413);
        const input = JSON.parse(body);
        if (input?.action === "rup-rate") {
          try {
            return reply(await (deps.rupRate ?? officialRupRate)(request.signal));
          } catch {
            return reply({ error: "A current official RUP rate is unavailable. Try again." }, 503);
          }
        }
        query = validateQuery(input);
      } catch (error) {
        return reply(
          { error: error instanceof Error ? error.message : "Choose a valid report." },
          400,
        );
      }
      const { state: stored, people } = await deps.load();
      if (query.courseId && !stored.courses.some((c) => c.id === query.courseId))
        return reply({ error: "This cohort is no longer available. Choose another cohort." }, 400);
      const now = deps.now?.() ?? new Date().toISOString();
      const state = normalizeCohortTimezones(stored, now);
      // Calculate complete wallets before report filters. Never allocate a filtered ledger.
      return reply(buildReport(state, balances(state, now), people, query, now));
    } catch {
      return reply({ error: "Could not load analytics. Try again." }, 500);
    }
  };
}

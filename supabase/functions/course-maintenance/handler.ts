import { execute, type State, type Command } from "../../../src/lib/course-platform/domain.ts";
import type { Rate } from "../../../src/lib/analytics/report.ts";
import { officialRupRate, RUP_SOURCE } from "../../../src/lib/analytics/rup.ts";

export type MaintenanceServices = {
  verifyToken: (token: string) => Promise<boolean>;
  snapshot: (token: string) => Promise<State | null>;
  commit: (expected: number, state: State) => Promise<void>;
  syncPaymentReminders?: (state: State, now: string) => Promise<void>;
  complete: (token: string) => Promise<void>;
  fetchRupRate?: (signal: AbortSignal) => Promise<Rate>;
  saveRupRate: (rate: Rate, source: string) => Promise<void>;
  now?: () => string;
};

export function createCourseMaintenanceHandler(services: MaintenanceServices) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
    const token = request.headers.get("x-course-job-token");
    if (!token) return new Response("Unauthorized", { status: 401 });
    let body: { action?: string } = {};
    try {
      const text = await request.text();
      if (text.trim()) body = JSON.parse(text);
    } catch {
      return Response.json({ error: "Invalid request body" }, { status: 400 });
    }
    if (body?.action === "rup-rate") {
      if (!(await services.verifyToken(token)))
        return new Response("Unauthorized", { status: 401 });
      try {
        const fresh = await (services.fetchRupRate ?? officialRupRate)(request.signal);
        await services.saveRupRate(fresh, RUP_SOURCE);
        return Response.json({ updated: true, date: fresh.date, rate: fresh.rate });
      } catch (error) {
        console.error("RUP exchange rate refresh failed", error);
        return Response.json(
          { error: "Could not refresh the official RUP rate." },
          { status: 503 },
        );
      }
    }
    const state = await services.snapshot(token);
    if (!state) return new Response("Unauthorized", { status: 401 });
    try {
      const now = services.now?.() ?? new Date().toISOString();
      const day = now.slice(0, 10);
      const commands: Command[] = state.courses
        .filter((c) => c.status === "active" && !c.end)
        .map((c) => ({
          id: `maintenance/${day}/${c.id}`,
          courseId: c.id,
          type: "renew",
          reason: "Scheduled forecast renewal",
          data: {},
        }))
        .filter((c) => !state.audit.some((a) => a.id === c.id));
      // Daily identities make retries safe. The next hourly invocation catches a
      // missed run or concurrent edit without changing an already committed result.
      let nextState = state;
      if (commands.length) {
        nextState = execute(
          state,
          commands.slice(0, 250),
          { id: "system", role: "admin", active: true },
          now,
          state.revision,
        );
        await services.commit(state.revision, nextState);
      }
      try {
        await services.syncPaymentReminders?.(nextState, now);
      } catch (error) {
        console.error("Course payment reminder sync failed", error);
      }
      await services.complete(token);
      return Response.json({ renewed: Math.min(commands.length, 250) });
    } catch (error) {
      console.error("Course maintenance failed", error);
      return Response.json(
        { error: "Maintenance did not commit; the next run will retry." },
        { status: 503 },
      );
    }
  };
}

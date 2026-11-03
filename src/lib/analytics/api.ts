import { supabase } from "../supabase";
import { authenticatedRead } from "../authenticated-read";
import { portalRequestError } from "../request-error";
import type { AnalyticsQuery, AnalyticsReport } from "./report";

export async function loadAnalytics(
  query: AnalyticsQuery,
  signal: AbortSignal,
): Promise<AnalyticsReport> {
  if (!supabase) throw new Error("Sign in to view analytics.");
  return authenticatedRead(
    async () => {
      const { data, error } = await supabase!.functions.invoke("admin-analytics", {
        body: query,
        signal,
      });
      if (error) {
        // Preserve a useful validation/authorization message without exposing server internals.
        const context = (error as { context?: Response }).context;
        if (context instanceof Response) {
          const body = await context
            .clone()
            .json()
            .catch(() => null);
          throw portalRequestError(
            { message: body?.error ?? "Could not load analytics.", code: `HTTP ${context.status}` },
            "Analytics",
          );
        }
        throw error;
      }
      if (!data?.summary || !Array.isArray(data.rows))
        throw new Error("The analytics response is incomplete. Try again.");
      return data as AnalyticsReport;
    },
    async () => {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      const { error } = await supabase!.auth.refreshSession();
      if (error) throw error;
    },
  );
}

export async function loadRupRate(signal: AbortSignal) {
  if (!supabase) throw new Error("Sign in to view exchange rates.");
  const { data, error } = await supabase.functions.invoke("admin-analytics", {
    body: { action: "rup-rate" },
    signal,
  });
  if (error) throw new Error("A current official RUP rate is unavailable. Try again.");
  return data;
}

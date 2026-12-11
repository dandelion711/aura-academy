import { canUseSupabase, supabase } from "./supabase";

export async function manageCalendarSubscription(action: "status" | "enable" | "revoke") {
  if (!canUseSupabase() || !supabase) throw new Error("calendar_preview");
  const { data, error } = await supabase.functions.invoke("calendar-feed", { body: { action } });
  if (error) {
    let code: string | undefined;
    if (error.context instanceof Response) {
      try {
        code = (await error.context.json()).error;
      } catch {
        /* Use the recoverable fallback. */
      }
    }
    throw new Error(code === "audit_read_only" ? "calendar_read_only" : "calendar_unavailable");
  }
  if (!data || !(data.url === null || typeof data.url === "string"))
    throw new Error("calendar_unavailable");
  if (data.url) {
    const url = new URL(data.url);
    const backend = new URL(import.meta.env.VITE_SUPABASE_URL!.trim());
    if (
      url.origin !== backend.origin ||
      !url.pathname.startsWith("/functions/v1/calendar-feed/v1.") ||
      !url.pathname.endsWith(".ics")
    )
      throw new Error("calendar_unavailable");
    const token = url.pathname.slice("/functions/v1/calendar-feed/".length);
    return `${window.location.origin}/calendar/${token}`;
  }
  return null;
}

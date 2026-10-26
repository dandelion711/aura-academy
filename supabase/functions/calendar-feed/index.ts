import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import { createCalendarFeedHandler } from "./handler.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const secret = Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}

Deno.serve(
  createCalendarFeedHandler({
    signingKey: Deno.env.get("CALENDAR_FEED_SIGNING_KEY") ?? "",
    publicUrl: `${url}/functions/v1/calendar-feed`,
    authenticate: async (authorization) => {
      const { data, error } = await admin.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
      if (error || !data.user) return null;
      return { id: data.user.id, readOnly: data.user.app_metadata?.lighthouse_audit === true };
    },
    manage: (student, action) =>
      rpc("manage_student_calendar_feed", { p_student: student, p_action: action }),
    read: (feed) => rpc("read_student_calendar_feed", { p_feed: feed }),
  }),
);

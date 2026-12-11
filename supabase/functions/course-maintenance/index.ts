import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import type { State } from "../../../src/lib/course-platform/domain.ts";
import { computeManagedPaymentReminders } from "../../../src/lib/course-platform/notifications.ts";
import { createCourseMaintenanceHandler } from "./handler.ts";

const client = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

Deno.serve(
  createCourseMaintenanceHandler({
    verifyToken: async (token) => {
      const { data, error } = await client.rpc("verify_course_maintenance_token", {
        p_token: token,
      });
      return !error && data === true;
    },
    snapshot: async (token) => {
      const { data, error } = await client.rpc("course_maintenance_snapshot", { p_token: token });
      return error ? null : (data as State);
    },
    commit: async (expected, next) => {
      const { error } = await client.rpc("course_platform_commit", {
        p_actor: null,
        p_expected: expected,
        p_state: next,
      });
      if (error) throw error;
    },
    syncPaymentReminders: async (state, now) => {
      const sync = computeManagedPaymentReminders(state, now);
      if (!sync.items.length && !sync.resolve.length) return;
      const { error } = await client.rpc("sync_course_platform_notifications", {
        p_items: sync.items,
        p_resolve: sync.resolve,
      });
      if (error) throw error;
    },
    complete: async (token) => {
      const { error } = await client.rpc("course_maintenance_complete", { p_token: token });
      if (error) throw error;
    },
    saveRupRate: async (rate, source) => {
      const { error } = await client.rpc("upsert_exchange_rate", {
        p_base: rate.base,
        p_quote: rate.quote,
        p_rate: rate.rate,
        p_date: rate.date,
        p_source: source,
      });
      if (error) throw error;
    },
  }),
);

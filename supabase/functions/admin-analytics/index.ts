import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import { createAnalyticsHandler } from "./handler.ts";
import type { State } from "../../../src/lib/course-platform/domain.ts";
import type { Person, Rate } from "../../../src/lib/analytics/report.ts";
import { officialRupRate, RUP_SOURCE } from "../../../src/lib/analytics/rup.ts";
import { validateRates } from "../../../src/lib/analytics/rates.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_ANON_KEY")!;
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
Deno.serve(
  createAnalyticsHandler({
    async authorize(authorization) {
      const caller = createClient(url, key, {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false },
      });
      const { data, error } = await caller.auth.getUser();
      if (error || !data.user) return null;
      const profile = await admin
        .from("profiles")
        .select("role,status")
        .eq("id", data.user.id)
        .single();
      if (profile.error) throw profile.error;
      return profile.data;
    },
    async load() {
      const { data, error } = await admin.rpc("course_platform_snapshot");
      if (error) throw error;
      const state = data as State;
      // Only resolve people participating in this ledger; no emails or credentials are returned.
      const ids = [
        ...new Set([
          ...state.enrollments.map((e) => e.studentId),
          ...state.obligations.map((o) => o.studentId),
          ...state.events.flatMap((e) => e.legs.map((l) => l.studentId)),
          ...state.earnings.map((e) => e.teacherId),
          ...state.sessions.flatMap((s) => s.teachers),
        ]),
      ];
      const people: Person[] = [];
      for (let offset = 0; offset < ids.length; offset += 200) {
        const result = await admin
          .from("profiles")
          .select("id,full_name")
          .in("id", ids.slice(offset, offset + 200));
        if (result.error) throw result.error;
        people.push(
          ...result.data.map((p) => ({ id: p.id, name: p.full_name?.trim() || "Unnamed account" })),
        );
      }
      return { state, people };
    },
    async rupRate(signal) {
      const { data: stored } = await admin.rpc("get_exchange_rate", {
        p_base: "USD",
        p_quote: "RUP",
      });
      if (stored && typeof stored === "object") {
        try {
          return validateRates([stored as Rate], "USD", ["RUP"])[0];
        } catch {
          // Stored quote is stale or invalid; refresh from CBPMR below.
        }
      }
      const fresh = await officialRupRate(signal);
      await admin
        .rpc("upsert_exchange_rate", {
          p_base: fresh.base,
          p_quote: fresh.quote,
          p_rate: fresh.rate,
          p_date: fresh.date,
          p_source: RUP_SOURCE,
        })
        .catch(() => {});
      return fresh;
    },
  }),
);

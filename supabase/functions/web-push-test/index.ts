import { createClient } from "npm:@supabase/supabase-js@2.114.0";
// @deno-types="npm:@types/web-push@3.6.4"
import webPush from "web-push";
import { isPushEndpoint } from "../web-push/policy.ts";

declare const EdgeRuntime: { waitUntil: (task: Promise<unknown>) => void };
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { headers: cors });
  }
  if (request.method !== "POST") {
    return reply({ error: "Method not allowed" }, 405);
  }
  const bearer = request.headers.get("authorization") || "";
  if (!bearer.startsWith("Bearer ")) {
    return reply({ error: "Sign in first" }, 401);
  }
  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
    const { data: identity, error: authError } = await admin.auth.getUser(bearer.slice(7));
    if (authError || !identity.user) {
      return reply({ error: "Sign in first" }, 401);
    }
    if (identity.user.app_metadata?.lighthouse_audit === true) {
      return reply({ error: "Audit accounts are read-only" }, 403);
    }
    const { data: caller, error: callerError } = await admin
      .from("profiles")
      .select("status,role")
      .eq("id", identity.user.id)
      .maybeSingle();
    if (callerError) throw callerError;
    if (caller?.status !== "active" || (caller.role !== "teacher" && caller.role !== "admin")) {
      return reply({ error: "Only active staff may test device notifications" }, 403);
    }
    const body = await request.json();
    if (
      typeof body.endpoint !== "string" ||
      body.endpoint.length > 2048 ||
      !isPushEndpoint(body.endpoint)
    ) {
      return reply({ error: "Invalid device" }, 400);
    }
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: bearer } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    let configuration = {
      publicKey: Deno.env.get("WEB_PUSH_PUBLIC_KEY"),
      privateKey: Deno.env.get("WEB_PUSH_PRIVATE_KEY"),
      subject: Deno.env.get("WEB_PUSH_SUBJECT"),
    };
    if (!Object.values(configuration).every(Boolean)) {
      const { data, error } = await admin.rpc("get_web_push_configuration");
      if (error) throw error;
      configuration = data;
    }
    if (!configuration?.publicKey || !configuration.privateKey || !configuration.subject) {
      return reply({ error: "Push is not configured" }, 503);
    }
    const { data: accepted, error: claimError } = await user.rpc("claim_web_push_test", {
      p_endpoint: body.endpoint,
    });
    if (claimError) throw claimError;
    if (!accepted) {
      return reply(
        {
          error: "Enable notifications first, or wait a minute before testing again",
        },
        429,
      );
    }
    const accountId = identity.user.id;
    EdgeRuntime.waitUntil(
      (async () => {
        await new Promise((resolve) => setTimeout(resolve, 20000));
        try {
          // Recheck after the delay: logout, account changes, and opt-out must cancel delivery.
          const [{ data: device, error: deviceError }, { data: profile, error: profileError }] =
            await Promise.all([
              admin
                .from("web_push_subscriptions")
                .select("id,endpoint,p256dh,auth,locale")
                .eq("user_id", accountId)
                .eq("endpoint", body.endpoint)
                .maybeSingle(),
              admin.from("profiles").select("status,role").eq("id", accountId).maybeSingle(),
            ]);
          if (deviceError || profileError) {
            throw new Error("Device lookup failed");
          }
          if (
            !device ||
            profile?.status !== "active" ||
            (profile.role !== "teacher" && profile.role !== "admin")
          )
            return;
          webPush.setVapidDetails(
            configuration.subject!,
            configuration.publicKey!,
            configuration.privateKey!,
          );
          await webPush.sendNotification(
            {
              endpoint: device.endpoint,
              keys: { p256dh: device.p256dh, auth: device.auth },
            },
            JSON.stringify({
              id: crypto.randomUUID(),
              endpoint: device.endpoint,
              locale: device.locale,
              test: true,
              url: "/portal",
            }),
            { TTL: 60, urgency: "high", timeout: 10000 },
          );
          console.info("Device notification test accepted by push service");
        } catch {
          // Never log endpoints, encryption keys, tokens, or private profile details.
          console.error("Device notification test delivery failed");
        }
      })(),
    );
    return reply({ scheduled: true, delaySeconds: 20 }, 202);
  } catch {
    return reply({ error: "The test could not be scheduled" }, 503);
  }
});

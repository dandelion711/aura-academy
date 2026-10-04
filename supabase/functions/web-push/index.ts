import { createClient } from "npm:@supabase/supabase-js@2.114.0";
// @deno-types="npm:@types/web-push@3.6.4"
import webPush from "web-push";
import { deliveryResult, isPushEndpoint, portalPushPath } from "./policy.ts";

type Job = {
  id: string;
  lease: string;
  subscription_id: string;
  notification_id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  locale: string;
  target: Record<string, unknown>;
};

type Configuration = {
  publicKey: string;
  privateKey: string;
  subject: string;
  jobToken: string;
};
let cachedConfiguration: { value: Configuration; expires: number } | null =
  null;

async function sameToken(actual: string, expected: string) {
  const digest = (value: string) =>
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  const [a, b] = await Promise.all([digest(actual), digest(expected)]);
  const first = new Uint8Array(a),
    second = new Uint8Array(b);
  let difference = 0;
  for (let index = 0; index < first.length; index++) {
    difference |= first[index] ^ second[index];
  }
  return difference === 0;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }
  const actualToken = request.headers.get("x-web-push-token") || "";
  if (!actualToken || actualToken.length > 200) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    const client = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
    // Keep existing environment-based deployments compatible. Otherwise read the
    // encrypted Vault configuration through a service-role-only RPC.
    let configuration = {
      publicKey: Deno.env.get("WEB_PUSH_PUBLIC_KEY"),
      privateKey: Deno.env.get("WEB_PUSH_PRIVATE_KEY"),
      subject: Deno.env.get("WEB_PUSH_SUBJECT"),
      jobToken: Deno.env.get("WEB_PUSH_JOB_TOKEN"),
    };
    if (!Object.values(configuration).every(Boolean)) {
      if (cachedConfiguration && cachedConfiguration.expires > Date.now()) {
        configuration = cachedConfiguration.value;
      } else {
        const { data, error } = await client.rpc("get_web_push_configuration");
        if (error) throw error;
        configuration = data;
        if (configuration && Object.values(configuration).every(Boolean)) {
          cachedConfiguration = {
            value: configuration as Configuration,
            expires: Date.now() + 60000,
          };
        }
      }
    }
    if (
      !configuration?.jobToken ||
      !(await sameToken(actualToken, configuration.jobToken))
    ) {
      return new Response("Unauthorized", { status: 401 });
    }
    const { publicKey, privateKey, subject } = configuration;
    if (!publicKey || !privateKey || !subject) {
      return Response.json({ error: "Push credentials are not configured." }, {
        status: 503,
      });
    }
    webPush.setVapidDetails(subject, publicKey, privateKey);
    const { data, error } = await client.rpc("claim_web_push_jobs", {
      p_limit: 20,
    });
    if (error) throw error;
    const jobs = data as Job[];
    const counts = {
      delivered: 0,
      retry: 0,
      expired: 0,
      failed: 0,
      skipped: 0,
    };
    // Five deliveries at a time keep invocations within Edge wall-time limits.
    for (let offset = 0; offset < jobs.length; offset += 5) {
      await Promise.all(
        jobs.slice(offset, offset + 5).map(async (job) => {
          let result: keyof typeof counts = "failed",
            code = "invalid-endpoint";
          if (isPushEndpoint(job.endpoint)) {
            // Re-check cancellation and account status immediately before external delivery.
            const { data: notice, error: noticeError } = await client
              .from("notifications")
              .select("recipient_id,read_at,resolved_at,target")
              .eq("id", job.notification_id)
              .maybeSingle();
            if (noticeError) throw noticeError;
            const { data: profile, error: profileError } = await client
              .from("profiles")
              .select("status")
              .eq(
                "id",
                notice?.recipient_id ?? "00000000-0000-0000-0000-000000000000",
              )
              .maybeSingle();
            if (profileError) throw profileError;
            const { data: device, error: deviceError } = await client
              .from("web_push_subscriptions")
              .select("user_id")
              .eq("id", job.subscription_id)
              .maybeSingle();
            if (deviceError) throw deviceError;
            if (
              !notice ||
              notice.read_at ||
              notice.resolved_at ||
              profile?.status !== "active" ||
              device?.user_id !== notice.recipient_id
            ) {
              result = "skipped";
              code = "notice-unavailable";
            } else {
              try {
                await webPush.sendNotification(
                  { endpoint: job.endpoint, keys: job.keys },
                  JSON.stringify({
                    id: job.notification_id,
                    endpoint: job.endpoint,
                    locale: job.locale,
                    url: portalPushPath(notice.target),
                  }),
                  { TTL: 3600, urgency: "normal", timeout: 10000 },
                );
                result = "delivered";
                code = "";
              } catch (caught) {
                const status = (caught as { statusCode?: number }).statusCode;
                result = deliveryResult(status);
                code = status ? `push-http-${status}` : "push-network-error";
              }
            }
          }
          const { error: completionError } = await client.rpc(
            "finish_web_push_job",
            {
              p_id: job.id,
              p_lease: job.lease,
              p_result: result,
              p_error: code || null,
            },
          );
          if (completionError) throw completionError;
          counts[result]++;
        }),
      );
    }
    // Logs deliberately omit payloads, endpoints, account IDs and encryption keys.
    console.info("Web push delivery", counts);
    return Response.json(counts);
  } catch {
    console.error("Web push delivery interrupted; leased jobs will retry.");
    return Response.json(
      { error: "Delivery interrupted. Pending jobs will retry." },
      { status: 503 },
    );
  }
});

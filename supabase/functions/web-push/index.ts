import { createClient } from "npm:@supabase/supabase-js@2.114.0";
// @deno-types="npm:@types/web-push@3.6.4"
import webPush from "web-push";
import { createWebPushHandler, type PushConfiguration, type PushJob } from "./handler.ts";

let cachedConfiguration: { value: PushConfiguration; expires: number } | null = null;

const client = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

Deno.serve(
  createWebPushHandler({
    async loadConfiguration() {
      // Keep existing environment-based deployments compatible. Otherwise read the
      // encrypted Vault configuration through a service-role-only RPC.
      const envConfig = {
        publicKey: Deno.env.get("WEB_PUSH_PUBLIC_KEY"),
        privateKey: Deno.env.get("WEB_PUSH_PRIVATE_KEY"),
        subject: Deno.env.get("WEB_PUSH_SUBJECT"),
        jobToken: Deno.env.get("WEB_PUSH_JOB_TOKEN"),
      };
      if (Object.values(envConfig).every(Boolean)) return envConfig;
      if (cachedConfiguration && cachedConfiguration.expires > Date.now()) {
        return cachedConfiguration.value;
      }
      const { data, error } = await client.rpc("get_web_push_configuration");
      if (error) throw error;
      if (data && Object.values(data).every(Boolean)) {
        cachedConfiguration = {
          value: data as PushConfiguration,
          expires: Date.now() + 60000,
        };
      }
      return data as Partial<PushConfiguration> | null;
    },
    async claimJobs(limit) {
      const { data, error } = await client.rpc("claim_web_push_jobs", { p_limit: limit });
      if (error) throw error;
      return data as PushJob[];
    },
    async checkDeliveryState(job) {
      const [noticeResult, deviceResult] = await Promise.all([
        client
          .from("notifications")
          .select("recipient_id,read_at,resolved_at,target,kind")
          .eq("id", job.notification_id)
          .maybeSingle(),
        client
          .from("web_push_subscriptions")
          .select("user_id,profiles(status)")
          .eq("id", job.subscription_id)
          .maybeSingle(),
      ]);
      if (noticeResult.error) throw noticeResult.error;
      if (deviceResult.error) throw deviceResult.error;
      const profile = deviceResult.data?.profiles as
        | { status?: string }
        | { status?: string }[]
        | null
        | undefined;
      const profileStatus = Array.isArray(profile)
        ? (profile[0]?.status ?? null)
        : (profile?.status ?? null);
      return {
        notice: noticeResult.data,
        profileStatus,
        deviceOwnerId: deviceResult.data?.user_id ?? null,
      };
    },
    configureVapid(subject, publicKey, privateKey) {
      webPush.setVapidDetails(subject, publicKey, privateKey);
    },
    async sendNotification(subscription, payload, options) {
      await webPush.sendNotification(subscription, payload, options);
    },
    async finishJob(id, lease, result, error) {
      const { error: completionError } = await client.rpc("finish_web_push_job", {
        p_id: id,
        p_lease: lease,
        p_result: result,
        p_error: error,
      });
      if (completionError) throw completionError;
    },
  }),
);

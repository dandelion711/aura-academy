import { deliveryResult, isPushEndpoint, portalPushPath } from "./policy.ts";

export type PushJob = {
  id: string;
  lease: string;
  subscription_id: string;
  notification_id: string;
  kind?: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  locale: string;
  target: Record<string, unknown>;
};

export type PushConfiguration = {
  publicKey: string;
  privateKey: string;
  subject: string;
  jobToken: string;
};

export type PushDeliveryState = {
  notice: {
    recipient_id: string;
    read_at: string | null;
    resolved_at: string | null;
    target: Record<string, unknown> | null;
    kind?: string | null;
  } | null;
  profileStatus: string | null;
  deviceOwnerId: string | null;
};

export type WebPushServices = {
  loadConfiguration: () => Promise<Partial<PushConfiguration> | null>;
  claimJobs: (limit: number) => Promise<PushJob[]>;
  checkDeliveryState: (job: PushJob) => Promise<PushDeliveryState>;
  configureVapid: (subject: string, publicKey: string, privateKey: string) => void;
  sendNotification: (
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: { TTL: number; urgency: "normal"; timeout: number },
  ) => Promise<void>;
  finishJob: (id: string, lease: string, result: string, error: string | null) => Promise<void>;
};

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

export function createWebPushHandler(services: WebPushServices) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }
    const actualToken = request.headers.get("x-web-push-token") || "";
    if (!actualToken || actualToken.length > 200) {
      return new Response("Unauthorized", { status: 401 });
    }
    try {
      const configuration = await services.loadConfiguration();
      if (!configuration?.jobToken || !(await sameToken(actualToken, configuration.jobToken))) {
        return new Response("Unauthorized", { status: 401 });
      }
      const { publicKey, privateKey, subject } = configuration;
      if (!publicKey || !privateKey || !subject) {
        return Response.json({ error: "Push credentials are not configured." }, { status: 503 });
      }
      services.configureVapid(subject, publicKey, privateKey);
      const jobs = await services.claimJobs(25);
      const counts = {
        delivered: 0,
        retry: 0,
        expired: 0,
        failed: 0,
        skipped: 0,
        interrupted: 0,
      };
      // Five deliveries at a time keep invocations within Edge wall-time limits.
      // Handle failures per job so one transient DB error never drops sibling
      // acknowledgments or abandons the remaining claimed jobs.
      for (let offset = 0; offset < jobs.length; offset += 5) {
        await Promise.allSettled(
          jobs.slice(offset, offset + 5).map(async (job) => {
            try {
              let result: "delivered" | "retry" | "expired" | "failed" | "skipped" = "failed";
              let code = "invalid-endpoint";
              if (isPushEndpoint(job.endpoint)) {
                const { notice, profileStatus, deviceOwnerId } =
                  await services.checkDeliveryState(job);
                if (
                  !notice ||
                  notice.read_at ||
                  notice.resolved_at ||
                  profileStatus !== "active" ||
                  deviceOwnerId !== notice.recipient_id
                ) {
                  result = "skipped";
                  code = "notice-unavailable";
                } else {
                  try {
                    await services.sendNotification(
                      { endpoint: job.endpoint, keys: job.keys },
                      JSON.stringify({
                        id: job.notification_id,
                        kind: notice.kind ?? job.kind,
                        endpoint: job.endpoint,
                        locale: job.locale,
                        url: portalPushPath(notice.target, job.notification_id),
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
              await services.finishJob(job.id, job.lease, result, code || null);
              counts[result]++;
            } catch {
              counts.interrupted++;
            }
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
  };
}

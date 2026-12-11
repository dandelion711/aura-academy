import assert from "node:assert/strict";
import { test } from "node:test";
import { createWebPushHandler, type PushJob } from "./handler.ts";

const config = {
  publicKey: "pub",
  privateKey: "priv",
  subject: "mailto:support@aura-academy.uk",
  jobToken: "expected-secret-token",
};

function makeJob(index: number, kind = "homework"): PushJob {
  return {
    id: `job-${index}`,
    lease: `lease-${index}`,
    subscription_id: `sub-${index}`,
    notification_id: `notice-${index}`,
    kind,
    endpoint: `https://fcm.googleapis.com/fcm/send/device-${index}`,
    keys: { p256dh: "p256dh", auth: "auth" },
    locale: "en",
    target: { view: "homework" },
  };
}

test("web-push rejects invalid tokens and non-POST requests", async () => {
  const handler = createWebPushHandler({
    loadConfiguration: async () => config,
    claimJobs: async () => [],
    checkDeliveryState: async () => ({ notice: null, profileStatus: null, deviceOwnerId: null }),
    configureVapid: () => {},
    sendNotification: async () => {},
    finishJob: async () => {},
  });
  assert.equal(
    (await handler(new Request("https://example.invalid", { method: "GET" }))).status,
    405,
  );
  assert.equal(
    (await handler(new Request("https://example.invalid", { method: "POST" }))).status,
    401,
  );
  assert.equal(
    (
      await handler(
        new Request("https://example.invalid", {
          method: "POST",
          headers: { "x-web-push-token": "wrong-token" },
        }),
      )
    ).status,
    401,
  );
});

test("one failing job never drops sibling acknowledgments or subsequent batches", async () => {
  const jobs = [1, 2, 3, 4, 5, 6].map((index) => makeJob(index));
  const finished: Array<{ id: string; result: string }> = [];
  const sentPayloads: Array<Record<string, unknown>> = [];
  let claimedLimit: number | undefined;
  const handler = createWebPushHandler({
    loadConfiguration: async () => config,
    claimJobs: async (limit) => {
      claimedLimit = limit;
      return jobs;
    },
    checkDeliveryState: async (job) => {
      if (job.id === "job-1") throw new Error("transient DB failure");
      return {
        notice: {
          recipient_id: "user-1",
          read_at: null,
          resolved_at: null,
          target: { view: "homework" },
          kind: job.id === "job-4" ? "exam" : job.kind,
        },
        profileStatus: "active",
        deviceOwnerId: "user-1",
      };
    },
    configureVapid: () => {},
    sendNotification: async (sub, payload) => {
      sentPayloads.push(JSON.parse(payload));
      if (sub.endpoint.endsWith("device-3")) {
        const err = new Error("Gone") as Error & { statusCode: number };
        err.statusCode = 410;
        throw err;
      }
    },
    finishJob: async (id, _lease, result) => {
      finished.push({ id, result });
    },
  });
  const response = await handler(
    new Request("https://example.invalid", {
      method: "POST",
      headers: { "x-web-push-token": config.jobToken },
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(claimedLimit, 25);
  const counts = await response.json();
  assert.equal(counts.interrupted, 1);
  assert.equal(counts.delivered, 4);
  assert.equal(counts.expired, 1);
  assert.deepEqual(finished.map((item) => [item.id, item.result]).sort(), [
    ["job-2", "delivered"],
    ["job-3", "expired"],
    ["job-4", "delivered"],
    ["job-5", "delivered"],
    ["job-6", "delivered"],
  ]);
  const notice2 = sentPayloads.find((item) => item.id === "notice-2");
  assert.equal(notice2?.kind, "homework");
  assert.equal(notice2?.url, "/portal?view=homework&notice=notice-2");
  const notice4 = sentPayloads.find((item) => item.id === "notice-4");
  assert.equal(notice4?.kind, "exam");
  assert.equal(notice4?.url, "/portal?view=homework&notice=notice-4");
});

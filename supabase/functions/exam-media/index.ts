import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import { AccessToken, RoomServiceClient, WebhookReceiver } from "npm:livekit-server-sdk@2.19.1";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers });
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return reply({});
  if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  const url = Deno.env.get("LIVEKIT_URL"),
    key = Deno.env.get("LIVEKIT_API_KEY"),
    secret = Deno.env.get("LIVEKIT_API_SECRET");
  let examId: string | null = null;
  try {
    const raw = await request.text();
    if (raw.length > 16000) return reply({ error: "Request too large" }, 413);
    if (new URL(request.url).pathname.endsWith("/webhook")) {
      if (!key || !secret) return reply({ error: "Media not configured" }, 503);
      let event;
      try {
        event = await new WebhookReceiver(key, secret).receive(
          raw,
          request.headers.get("Authorization") ?? "",
        );
      } catch {
        return reply({ error: "Invalid webhook signature" }, 401);
      }
      const id = event.room?.name?.replace(/^exam-/, "");
      if (id && /^[0-9a-f-]{36}$/i.test(id)) {
        const actor = event.participant?.identity;
        const code = `PROVIDER_${event.event}`.toUpperCase();
        const { error } = await admin.rpc("live_exam_provider_event", {
          p_id: id,
          p_event_id: event.id,
          p_code: code,
          p_actor: actor && /^[0-9a-f-]{36}$/i.test(actor) ? actor : null,
        });
        if (error) return reply({ error: "Could not record event" }, 500);
      }
      return reply({});
    }
    const body = JSON.parse(raw);
    if (typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id)) examId = body.id;
    if (body.action === "maintenance") {
      const { data: allowed } = await admin.rpc("exam_job_check", {
        p_token: request.headers.get("x-exam-job") ?? "",
      });
      if (!allowed) return reply({ error: "Forbidden" }, 403);
      const { data: pending, error } = await admin.rpc("live_exam_cleanup");
      if (error) throw error;
      if (!url || !key || !secret) return reply({ error: "Media not configured" }, 503);
      const client = new RoomServiceClient(url.replace(/^wss:/, "https:"), key, secret);
      let completed = 0;
      for (const exam of pending ?? []) {
        try {
          if (exam.closing) {
            for (const identity of exam.issued) {
              try {
                await client.removeParticipant(`exam-${exam.id}`, identity, {
                  revokeTokenTs: BigInt(Math.ceil(Date.now() / 1000) + 1),
                });
              } catch (e) {
                if ((e as { status?: number }).status !== 404) throw e;
              }
            }
            try {
              await client.deleteRoom(`exam-${exam.id}`);
            } catch (e) {
              if ((e as { status?: number }).status !== 404) throw e;
            }
            await admin.rpc("live_exam_cleanup", { p_ack: exam.id });
            completed++;
          } else {
            const participants = await client.listParticipants(`exam-${exam.id}`);
            for (const participant of participants)
              if (!exam.allowed.includes(participant.identity))
                await client.removeParticipant(`exam-${exam.id}`, participant.identity, {
                  revokeTokenTs: BigInt(Math.ceil(Date.now() / 1000) + 1),
                });
          }
        } catch {
          await admin.rpc("live_exam_system_event", {
            p_id: exam.id,
            p_code: "MEDIA_CLEANUP_FAILED",
          });
        }
      }
      return reply({ completed });
    }
    const authorization = request.headers.get("Authorization");
    const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization ?? "" } },
      auth: { persistSession: false },
    });
    const {
      data: { user },
      error,
    } = await caller.auth.getUser();
    if (error || !user) return reply({ error: "Sign in to continue" }, 401);
    const { data: access, error: denied } = await caller.rpc("live_exam_api", {
      p_action: "token",
      p_id: body.id,
    });
    if (denied) return reply({ error: denied.message }, 403);
    if (!url || !key || !secret) {
      await admin.rpc("live_exam_system_event", { p_id: body.id, p_code: "MEDIA_NOT_CONFIGURED" });
      return reply(
        {
          error: "Exam video is not configured. Contact your administrator.",
          code: "MEDIA_NOT_CONFIGURED",
        },
        503,
      );
    }
    const client = new RoomServiceClient(url.replace(/^wss:/, "https:"), key, secret);
    await client.createRoom({ name: `exam-${body.id}`, emptyTimeout: 60, maxParticipants: 50 });
    const token = new AccessToken(key, secret, { identity: user.id, ttl: 60 });
    token.addGrant({
      roomJoin: true,
      room: `exam-${body.id}`,
      canPublish: access.role === "student",
      canPublishSources: access.role === "student" ? ["camera"] : [],
      canSubscribe: access.role !== "student",
      canPublishData: false,
      canUpdateOwnMetadata: false,
    });
    return reply({ url, token: await token.toJwt(), endsAt: access.endsAt });
  } catch {
    if (examId)
      await admin.rpc("live_exam_system_event", { p_id: examId, p_code: "MEDIA_SERVICE_FAILURE" });
    return reply({ error: "Could not connect to exam video" }, 500);
  }
});

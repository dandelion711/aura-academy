import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import { execute, type State, type Command } from "../../../src/lib/course-platform/domain.ts";
Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const token = request.headers.get("x-course-job-token");
  if (!token) return new Response("Unauthorized", { status: 401 });
  const client = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await client.rpc("course_maintenance_snapshot", { p_token: token });
  if (error) return new Response("Unauthorized", { status: 401 });
  try {
    const state = data as State,
      now = new Date().toISOString(),
      day = now.slice(0, 10);
    const commands: Command[] = state.courses
      .filter((c) => c.status === "active" && !c.end)
      .map((c) => ({
        id: `maintenance/${day}/${c.id}`,
        courseId: c.id,
        type: "renew",
        reason: "Scheduled forecast renewal",
        data: {},
      }))
      .filter((c) => !state.audit.some((a) => a.id === c.id));
    // Daily identities make retries safe. The next hourly invocation catches a
    // missed run or concurrent edit without changing an already committed result.
    if (commands.length) {
      const next = execute(
        state,
        commands.slice(0, 250),
        { id: "system", role: "admin", active: true },
        now,
        state.revision,
      );
      const result = await client.rpc("course_platform_commit", {
        p_actor: null,
        p_expected: state.revision,
        p_state: next,
      });
      if (result.error) throw result.error;
    }
    const result = await client.rpc("course_maintenance_complete", { p_token: token });
    if (result.error) throw result.error;
    return Response.json({ renewed: Math.min(commands.length, 250) });
  } catch (error) {
    console.error("Course maintenance failed", error);
    return Response.json(
      { error: "Maintenance did not commit; the next run will retry." },
      { status: 503 },
    );
  }
});

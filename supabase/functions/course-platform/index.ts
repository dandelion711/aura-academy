import {
  filterCourseState,
  visibleCourseBalances,
} from "../../../src/lib/course-platform/access.ts";
import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import {
  execute,
  preview,
  emptyState,
  canonical,
  unpricedCourses,
  normalizeCohortTimezones,
  type State,
  type Command,
} from "../../../src/lib/course-platform/domain.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
async function digest(value: unknown) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(value))),
  );
  return Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return response({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!,
      key = Deno.env.get("SUPABASE_ANON_KEY")!,
      secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authorization = request.headers.get("Authorization");
    if (!authorization) return response({ error: "Sign in to continue" }, 401);
    const caller = createClient(url, key, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const admin = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: auth, error: authError } = await caller.auth.getUser();
    if (authError || !auth.user) return response({ error: "Sign in to continue" }, 401);
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id,role,status")
      .eq("id", auth.user.id)
      .single();
    if (profileError || !profile || profile.status !== "active")
      return response({ error: "An active portal account is required" }, 403);
    const text = await request.text();
    if (text.length > 1_000_000)
      return response({ error: "This change is too large. Split it into smaller batches" }, 413);
    const body = JSON.parse(text);
    const { data, error } = await admin.rpc("course_platform_snapshot");
    if (error) throw error;
    const now = new Date().toISOString();
    const state = normalizeCohortTimezones(data as State, now);
    if (body.action === "load") {
      const safe = filterCourseState(state, profile.id, profile.role);
      let people: { id: string; full_name: string; role: string }[] = [];
      if (profile.role === "admin") {
        for (let from = 0; ; from += 1000) {
          const result = await admin
            .from("profiles")
            .select("id,full_name,role")
            .order("id")
            .range(from, from + 999);
          if (result.error) throw result.error;
          people.push(...result.data);
          if (result.data.length < 1000) break;
        }
      } else {
        const ids = [
          ...new Set([
            profile.id,
            ...safe.enrollments.map((e) => e.studentId),
            ...safe.sessions.flatMap((l) => l.teachers),
          ]),
        ];
        if (ids.length) {
          const result = await admin.from("profiles").select("id,full_name,role").in("id", ids);
          if (result.error) throw result.error;
          people = result.data;
        }
      }
      const ids = [
        ...safe.courses.map((c) => c.id),
        ...safe.courses.flatMap((c) => c.subjects.map((sub) => `${c.id}/${sub.id}`)),
        ...safe.sessions.map((l) => l.id),
      ];
      const mapped = await admin.rpc("course_portal_identities", { p_ids: ids });
      if (mapped.error) throw mapped.error;
      const identities = mapped.data as Record<string, string>;
      const meetingUrls: Record<string, string> = {};
      for (let start = 0; start < safe.sessions.length; start += 200) {
        const rows = await admin
          .from("lessons")
          .select("id,meeting_url")
          .in(
            "id",
            safe.sessions.slice(start, start + 200).map((l) => identities[l.id]),
          );
        if (rows.error) throw rows.error;
        for (const row of rows.data) if (row.meeting_url) meetingUrls[row.id] = row.meeting_url;
      }
      return response({
        identities,
        meetingUrls,
        state: safe,
        balances: visibleCourseBalances(state, profile.id, profile.role, now),
        now,
        unpricedCourseIds:
          profile.role === "teacher"
            ? []
            : unpricedCourses(state, profile.role === "student" ? profile.id : undefined),
        people: people.map((p) => ({ id: p.id, name: p.full_name, role: p.role })),
      });
    }
    if (
      profile.role !== "admin" &&
      (profile.role !== "teacher" ||
        !Array.isArray(body.commands) ||
        body.commands.some(
          (c: Command) =>
            ![
              "session.attendance",
              "session.cancel_replace",
              "session.cancel",
              "session.reschedule",
            ].includes(c.type),
        ))
    )
      return response({ error: "Administrator access required" }, 403);
    const actor = { id: profile.id, role: profile.role, active: true };
    if (body.action === "erase") {
      const erased = await admin.rpc("course_platform_erase", {
        p_actor: profile.id,
        p_course: body.courseId,
        p_expected: body.revision,
        p_confirmation: body.confirmation,
      });
      if (erased.error) throw erased.error;
      const next = normalizeCohortTimezones(erased.data as State, now);
      return response({
        state: filterCourseState(next, profile.id, profile.role),
        balances: visibleCourseBalances(next, profile.id, profile.role, now),
      });
    }
    if (body.action === "draft") {
      const { error } = await admin.rpc("course_platform_draft", {
        p_actor: profile.id,
        p_id: body.id,
        p_revision: state.revision,
        p_commands: body.commands ?? [],
        p_delete: body.remove === true,
      });
      if (error) throw error;
      return response({ saved: true });
    }
    const commands = body.commands as Command[];
    // References to portal people are verified against authoritative roles, never user metadata.
    const people: { id: string; role: string; status: string }[] = [];
    for (let from = 0; ; from += 1000) {
      const result = await admin
        .from("profiles")
        .select("id,role,status")
        .order("id")
        .range(from, from + 999);
      if (result.error) throw result.error;
      people.push(...result.data);
      if (result.data.length < 1000) break;
    }
    const result = preview(state, commands, actor, now);
    const students = new Set(people.filter((p) => p.role === "student").map((p) => p.id));
    const teachers = new Set(people.filter((p) => p.role === "teacher").map((p) => p.id));
    if (
      result.next.enrollments.some((e) => !students.has(e.studentId)) ||
      result.next.sessions.some((l) => l.teachers.some((t) => !teachers.has(t)))
    )
      return response({ error: "Choose existing student and teacher accounts" }, 400);
    const financial = {
      lessons: result.lessons,
      before: result.before,
      after: result.after,
      teacherAfter: result.teacherAfter,
      obligations: result.next.obligations,
      issues: result.issues,
    };
    const token = await digest({
      actor: profile.id,
      revision: state.revision,
      commands,
      financial,
    });
    if (body.action === "preview")
      return response(
        profile.role === "admin"
          ? { ...result, next: undefined, token }
          : {
              revision: result.revision,
              at: result.at,
              lessons: result.lessons
                .filter(
                  (x) =>
                    x.after.teachers.includes(profile.id) ||
                    x.before?.teachers.includes(profile.id),
                )
                .map((x) => ({
                  ...x,
                  before: x.before ? { ...x.before, attendance: undefined, reason: "" } : null,
                  after: { ...x.after, attendance: undefined, reason: "" },
                })),
              before: [],
              after: [],
              teacherBefore: [],
              teacherAfter: [],
              issues: [],
              token,
            },
      );
    if (body.action !== "apply") return response({ error: "Unknown operation" }, 400);
    const retry = commands.every((c) => state.audit.some((a) => a.id === c.id));
    if (!retry && body.token !== token)
      return response(
        { error: "The preview changed. Review the updated impact; your draft is retained" },
        409,
      );
    if (retry) {
      execute(state, commands, actor, now, state.revision);
      return response({
        state: filterCourseState(state, profile.id, profile.role),
        balances: visibleCourseBalances(state, profile.id, profile.role, now),
        replayed: true,
      });
    }
    if (profile.role === "admin" && result.issues.length && !body.acknowledgeIssues)
      return response(
        {
          error: "Review the timetable and missing-setup warnings before saving",
          issues: result.issues,
        },
        409,
      );
    const { error: commitError } = await admin.rpc("course_platform_commit", {
      p_actor: profile.id,
      p_expected: state.revision,
      p_state: result.next,
    });
    if (commitError) throw commitError;
    return response({
      state: filterCourseState(result.next, profile.id, profile.role),
      balances: visibleCourseBalances(result.next, profile.id, profile.role, now),
    });
  } catch (error) {
    return response(
      {
        error:
          error instanceof Error
            ? error.message
            : ((error as { message?: string }).message ?? "Unable to complete this change"),
      },
      400,
    );
  }
});

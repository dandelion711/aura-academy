import { scopePortalState } from "../../../src/lib/course-platform/read-scope.ts";
import {
  filterCourseState,
  visibleCourseBalances,
} from "../../../src/lib/course-platform/access.ts";
import {
  teacherCanManage,
  teacherCommandTypes,
} from "../../../src/lib/course-platform/teacher-access.ts";
import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import { teacherReview } from "../../../src/lib/course-platform/teacher-review.ts";
import { visibleTeacherStudentBilling } from "../../../src/lib/course-platform/teacher-billing.ts";
import {
  execute,
  preview,
  canonical,
  unpricedCourses,
  normalizeCohortTimezones,
  type State,
  type Command,
} from "../../../src/lib/course-platform/domain.ts";
import { executeAttendance } from "../../../src/lib/course-platform/attendance.ts";
import { extractCourseNotifications } from "../../../src/lib/course-platform/notifications.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SupabaseClients = {
  factory: typeof createClient;
  cacheKey: string;
  admin: ReturnType<typeof createClient>;
  authClient: ReturnType<typeof createClient>;
};

let cachedClients: SupabaseClients | null = null;

function getClients(url: string, key: string, secret: string) {
  const cacheKey = `${url}|${key}|${secret}`;
  if (
    cachedClients &&
    cachedClients.factory === createClient &&
    cachedClients.cacheKey === cacheKey
  ) {
    return cachedClients;
  }
  const admin = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const authClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedClients = { factory: createClient, cacheKey, admin, authClient };
  return cachedClients;
}

async function authenticateAttendance(
  authClient: ReturnType<typeof createClient>,
  url: string,
  key: string,
  authorization: string,
): Promise<{ userId: string; sessionId: string | null; lighthouseAudit: boolean } | null> {
  const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
  if (!match) return null;
  const jwt = match[1];
  if (typeof authClient.auth?.getClaims === "function") {
    const { data, error } = await authClient.auth.getClaims(jwt);
    const claims = data?.claims as
      | { sub?: unknown; session_id?: unknown; app_metadata?: { lighthouse_audit?: unknown } }
      | undefined;
    if (error || typeof claims?.sub !== "string" || !UUID_RE.test(claims.sub)) return null;
    return {
      userId: claims.sub,
      sessionId:
        typeof claims.session_id === "string" && UUID_RE.test(claims.session_id)
          ? claims.session_id
          : null,
      lighthouseAudit: claims.app_metadata?.lighthouse_audit === true,
    };
  }
  const caller = createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: auth, error: authError } = await caller.auth.getUser();
  if (authError || !auth.user) return null;
  return {
    userId: auth.user.id,
    sessionId: null,
    lighthouseAudit: auth.user.app_metadata?.lighthouse_audit === true,
  };
}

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
    const text = await request.text();
    if (text.length > 1_000_000)
      return response({ error: "This change is too large. Split it into smaller batches" }, 413);
    const body = JSON.parse(text);
    const { admin, authClient } = getClients(url, key, secret);

    if (body.action === "attendance") {
      const identity = await authenticateAttendance(authClient, url, key, authorization);
      if (!identity) return response({ error: "Sign in to continue" }, 401);
      if (identity.lighthouseAudit) return response({ error: "Audit accounts are read-only" }, 403);
      if (!Array.isArray(body.commands) || body.commands.length < 1 || body.commands.length > 250) {
        return response({ error: "Submit 1–250 operations" }, 400);
      }
      const commands = body.commands as Command[];
      const firstLessonId = commands[0]?.data?.id;
      const firstCourseId = commands[0]?.courseId;
      if (
        commands.some(
          (c) =>
            c.type !== "session.attendance" ||
            typeof c.data?.id !== "string" ||
            c.data.id !== firstLessonId ||
            typeof c.courseId !== "string" ||
            c.courseId !== firstCourseId ||
            typeof c.data?.studentId !== "string" ||
            !UUID_RE.test(c.data.studentId),
        )
      ) {
        return response({ error: "Choose a participating student" }, 400);
      }
      const studentIds = [...new Set(commands.map((c) => String(c.data.studentId)))];
      const commandIds = commands
        .map((c) => c.id)
        .filter((id): id is string => typeof id === "string" && id.length > 0);
      let outcome: ReturnType<typeof executeAttendance> | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const { data: ctx, error: ctxError } = await admin.rpc(
          "course_platform_attendance_context",
          {
            p_actor: identity.userId,
            p_session_id: identity.sessionId,
            p_lesson_id: firstLessonId,
            p_course_id: firstCourseId,
            p_student_ids: studentIds,
            p_command_ids: commandIds,
          },
        );
        if (ctxError) throw Object.assign(new Error("rpc_failed"), { internal: true });
        if (ctx?.error) return response({ error: ctx.error }, ctx.status ?? 403);
        const now = new Date().toISOString();
        outcome = executeAttendance(
          ctx.state as State,
          commands,
          { id: ctx.actor.id, role: ctx.actor.role, active: true },
          now,
        );
        if (outcome.replayed) return response(outcome.delta);
        const { error: commitError } = await admin.rpc("course_platform_commit_attendance", {
          p_actor: identity.userId,
          p_session_id: identity.sessionId,
          p_expected: (ctx.state as State).revision,
          p_next_revision: outcome.nextRevision,
          p_lesson: outcome.lesson,
          p_obligations: outcome.changedObligations,
          p_earnings: outcome.changedEarnings,
          p_audit: outcome.newAudit,
        });
        if (!commitError) break;
        if (
          commitError.message ===
            "The course or financial data changed. Refresh the preview; your draft is retained" &&
          attempt === 0
        ) {
          continue;
        }
        throw commitError;
      }
      if (!outcome) throw Object.assign(new Error("rpc_failed"), { internal: true });
      if (outcome.notifications.items.length || outcome.notifications.resolve.length) {
        try {
          const { error: syncError } = await admin.rpc("sync_course_platform_notifications", {
            p_items: outcome.notifications.items,
            p_resolve: outcome.notifications.resolve,
          });
          if (syncError) console.error("Course notification sync failed", syncError);
        } catch (syncError) {
          console.error("Course notification sync failed", syncError);
        }
      }
      return response(outcome.delta);
    }

    const caller = createClient(url, key, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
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
    // Preserve the normal dashboard and pure previews; reject every mutation before any RPC.
    if (
      auth.user.app_metadata?.lighthouse_audit === true &&
      !["load", "students", "preview"].includes(body.action)
    )
      return response({ error: "Audit accounts are read-only" }, 403);
    if (body.action === "students" && (profile.role === "admin" || !body.courseId)) {
      if (!["admin", "teacher"].includes(profile.role))
        return response(
          { error: "You can only enroll students in your own or assigned cohorts" },
          403,
        );
      const query = typeof body.query === "string" ? body.query.trim().slice(0, 80) : "";
      const found = await admin
        .from("profiles")
        .select("id,full_name,status")
        .eq("role", "student")
        .eq("status", "active")
        .ilike("full_name", `%${query.replace(/[\\%_]/g, "\\$&")}%`)
        .order("full_name")
        .order("id")
        .limit(20);
      if (found.error) throw Object.assign(new Error("rpc_failed"), { internal: true });
      return response({
        students: found.data.map((p) => ({ id: p.id, name: p.full_name, status: p.status })),
      });
    }
    const { data, error } = await admin.rpc("course_platform_snapshot");
    if (error) throw Object.assign(new Error("rpc_failed"), { internal: true });
    const now = new Date().toISOString();
    const state = normalizeCohortTimezones(data as State, now);
    if (body.action === "students") {
      if (
        !["admin", "teacher"].includes(profile.role) ||
        (profile.role === "teacher" &&
          body.courseId &&
          !teacherCanManage(state, profile.id, body.courseId))
      )
        return response(
          { error: "You can only enroll students in your own or assigned cohorts" },
          403,
        );
      const query = typeof body.query === "string" ? body.query.trim().slice(0, 80) : "";
      const found = await admin
        .from("profiles")
        .select("id,full_name,status")
        .eq("role", "student")
        .eq("status", "active")
        .ilike("full_name", `%${query.replace(/[\\%_]/g, "\\$&")}%`)
        .order("full_name")
        .order("id")
        .limit(20);
      if (found.error) throw Object.assign(new Error("rpc_failed"), { internal: true });
      return response({
        students: found.data.map((p) => ({ id: p.id, name: p.full_name, status: p.status })),
      });
    }
    if (body.action === "load") {
      const authorized = filterCourseState(state, profile.id, profile.role);
      let requestedCourseIds: string[] | undefined;
      if (body.courseIds !== undefined) {
        if (
          !Array.isArray(body.courseIds) ||
          body.courseIds.length > 250 ||
          body.courseIds.some((id: unknown) => typeof id !== "string")
        )
          return response({ error: "Invalid cohort selection" }, 400);
        const headers = await admin.rpc("course_portal_identities", {
          p_ids: authorized.courses.map((course) => course.id),
        });
        if (headers.error) throw headers.error;
        requestedCourseIds = authorized.courses
          .filter(
            (course) =>
              body.courseIds.includes(course.id) ||
              body.courseIds.includes(headers.data[course.id]),
          )
          .map((course) => course.id);
      }
      const scoped = scopePortalState(
        authorized,
        body.scope === "current" ? "current" : "history",
        requestedCourseIds,
      );
      const safe = scoped.state;
      const deferred = new Set(scoped.deferredCourseIds);
      const people: { id: string; full_name: string; role: string; status: string }[] = [];
      if (profile.role === "admin") {
        for (let from = 0; ; from += 1000) {
          const result = await admin
            .from("profiles")
            .select("id,full_name,role,status")
            .order("id")
            .range(from, from + 999);
          if (result.error) throw Object.assign(new Error("rpc_failed"), { internal: true });
          people.push(...result.data);
          if (result.data.length < 1000) break;
        }
      } else {
        const ids = [
          ...new Set([
            profile.id,
            ...safe.enrollments.map((e) => e.studentId),
            ...safe.sessions.flatMap((l) => l.teachers),
            ...safe.plans.flatMap((p) => p.teachers),
          ]),
        ];
        for (let start = 0; start < ids.length; start += 200) {
          const result = await admin
            .from("profiles")
            .select("id,full_name,role,status")
            .in("id", ids.slice(start, start + 200));
          if (result.error) throw Object.assign(new Error("rpc_failed"), { internal: true });
          people.push(...result.data);
        }
      }
      const ids = [
        ...safe.courses.map((c) => c.id),
        ...safe.courses.flatMap((c) => c.subjects.map((sub) => `${c.id}/${sub.id}`)),
        ...safe.sessions.map((l) => l.id),
      ];
      const mapped = await admin.rpc("course_portal_identities", { p_ids: ids });
      if (mapped.error) throw Object.assign(new Error("rpc_failed"), { internal: true });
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
        if (rows.error) throw Object.assign(new Error("rpc_failed"), { internal: true });
        for (const row of rows.data) if (row.meeting_url) meetingUrls[row.id] = row.meeting_url;
      }
      return response({
        identities,
        meetingUrls,
        deferredCourseIds: scoped.deferredCourseIds,
        cohortTeachers: scoped.cohortTeachers,
        state: safe,
        balances: visibleCourseBalances(state, profile.id, profile.role, now).filter(
          (account) => !deferred.has(account.courseId),
        ),
        studentBilling: visibleTeacherStudentBilling(state, profile.id, profile.role, now).filter(
          (account) => !deferred.has(account.courseId),
        ),
        now,
        unpricedCourseIds:
          profile.role === "teacher"
            ? []
            : unpricedCourses(state, profile.role === "student" ? profile.id : undefined),
        people: people
          .filter((p) => p.status !== "archived")
          .map((p) => ({
            id: p.id,
            name: p.full_name,
            role: p.role,
            status: p.status,
          })),
      });
    }
    if (
      profile.role !== "admin" &&
      (profile.role !== "teacher" ||
        !["preview", "apply"].includes(body.action) ||
        !Array.isArray(body.commands) ||
        body.commands.some((c: Command) => !teacherCommandTypes.includes(c.type)))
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
        studentBilling: visibleTeacherStudentBilling(next, profile.id, profile.role, now),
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
    const finishing = commands
      .filter((c) => c.type === "course.status" && c.data.status === "finished")
      .map((c) => c.courseId!);
    const learningRecordIds = new Set<string>();
    if (finishing.length) {
      const protectedLessons = await admin.rpc("course_finish_protected_lessons", {
        p_course_ids: finishing,
      });
      if (protectedLessons.error) throw protectedLessons.error;
      for (const id of protectedLessons.data as string[]) learningRecordIds.add(id);
    }
    const result = preview(state, commands, actor, now, learningRecordIds);
    const students = new Set(people.filter((p) => p.role === "student").map((p) => p.id));
    const teachers = new Set(
      people.filter((p) => p.role === "teacher" && p.status !== "archived").map((p) => p.id),
    );
    const activeTeachers = new Set(
      people.filter((p) => p.role === "teacher" && p.status === "active").map((p) => p.id),
    );
    if (
      commands.some(
        (c) =>
          c.type === "course.managers" &&
          (!Array.isArray(c.data.teacherIds) ||
            c.data.teacherIds.some((id: string) => !activeTeachers.has(id))),
      )
    )
      return response({ error: "Choose active teacher accounts as cohort managers" }, 400);
    const activeStudents = new Set(
      people.filter((p) => p.role === "student" && p.status === "active").map((p) => p.id),
    );
    if (
      profile.role === "teacher" &&
      commands.some(
        (c) =>
          c.type === "enrollment.set" &&
          !activeStudents.has(c.data.studentId) &&
          !state.audit.some((a) => a.id === c.id),
      )
    )
      return response({ error: "Choose an active existing student account" }, 400);
    const existingEnrollments = new Set(state.enrollments.map((e) => `${e.id}:${e.studentId}`));
    const existingSessionTeachers = new Map(state.sessions.map((l) => [l.id, new Set(l.teachers)]));
    if (
      result.next.enrollments.some(
        (e) => !existingEnrollments.has(`${e.id}:${e.studentId}`) && !students.has(e.studentId),
      ) ||
      result.next.sessions.some((l) => {
        const previous = existingSessionTeachers.get(l.id);
        return l.teachers.some((t) => !previous?.has(t) && !teachers.has(t));
      })
    )
      return response({ error: "Choose existing student and teacher accounts" }, 400);
    const financial = {
      lessons: result.lessons,
      deprecatedLessons: result.deprecatedLessons ?? [],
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
    const reviewed =
      profile.role === "admin"
        ? { ...result, next: undefined }
        : teacherReview(result, commands, profile.id);
    const visibleIssues = reviewed.issues;
    if (body.action === "preview") return response({ ...reviewed, token });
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
        studentBilling: visibleTeacherStudentBilling(state, profile.id, profile.role, now),
        replayed: true,
      });
    }
    if (visibleIssues.length && !body.acknowledgeIssues)
      return response(
        {
          error: "Review the timetable and missing-setup warnings before saving",
          issues: visibleIssues,
        },
        409,
      );
    const { error: commitError } = await admin.rpc("course_platform_commit", {
      p_actor: profile.id,
      p_expected: state.revision,
      p_state: result.next,
    });
    if (commitError) throw commitError;
    try {
      const sync = extractCourseNotifications(state, result.next, commands, profile.id, now);
      if (sync.items.length || sync.resolve.length) {
        const { error: syncError } = await admin.rpc("sync_course_platform_notifications", {
          p_items: sync.items,
          p_resolve: sync.resolve,
        });
        if (syncError) console.error("Course notification sync failed", syncError);
      }
    } catch (syncError) {
      console.error("Course notification sync failed", syncError);
    }
    return response({
      state: filterCourseState(result.next, profile.id, profile.role),
      balances: visibleCourseBalances(result.next, profile.id, profile.role, now),
      studentBilling: visibleTeacherStudentBilling(result.next, profile.id, profile.role, now),
    });
  } catch (error) {
    if (error && typeof error === "object" && "internal" in error) {
      return response({ error: "Unable to complete this change. Try again." }, 503);
    }
    const dbError = error as { code?: string; message?: string } | null;
    if (dbError?.message && (dbError.code === "P0001" || dbError.code === "42501")) {
      return response(
        { error: dbError.message },
        dbError.message === "Sign in to continue" ? 401 : dbError.code === "42501" ? 403 : 400,
      );
    }
    if (error instanceof Error) {
      return response({ error: error.message || "Unable to complete this change" }, 400);
    }
    return response({ error: "Unable to complete this change. Try again." }, 503);
  }
});

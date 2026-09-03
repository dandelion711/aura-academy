import { createClient } from "npm:@supabase/supabase-js@2.114.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type RequestBody = {
  action: "create" | "update";
  userId?: string;
  role?: "student" | "teacher";
  fullName: string;
  email: string;
  password?: string;
  classId?: string;
  specialty?: string;
  status?: "active" | "paused" | "invited";
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return response({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publicKey = Deno.env.get("SUPABASE_ANON_KEY");
  const secretKey =
    Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!supabaseUrl || !publicKey || !secretKey || !authorization)
    return response({ error: "Server configuration is incomplete" }, 500);

  const callerClient = createClient(supabaseUrl, publicKey, {
    global: { headers: { Authorization: authorization } },
  });
  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: authData, error: authError } = await callerClient.auth.getUser();
  if (authError || !authData.user) return response({ error: "Not authenticated" }, 401);

  const { data: caller, error: callerError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .single();
  if (callerError || !caller) return response({ error: "Caller profile not found" }, 403);

  let body: RequestBody;
  try {
    body = await request.json();
  } catch {
    return response({ error: "Invalid request body" }, 400);
  }

  const canManageRole = (targetRole: "student" | "teacher") =>
    caller.role === "admin" || (caller.role === "teacher" && targetRole === "student");

  if (body.action === "create") {
    if (!body.role || !canManageRole(body.role))
      return response({ error: "You cannot create this account type" }, 403);
    if (!body.password || body.password.length < 8)
      return response({ error: "Password must contain at least 8 characters" }, 400);

    const { data, error } = await adminClient.auth.admin.createUser({
      email: body.email.trim().toLowerCase(),
      password: body.password,
      email_confirm: true,
      app_metadata: { role: body.role },
      user_metadata: { full_name: body.fullName.trim(), specialty: body.specialty?.trim() ?? "" },
    });
    if (error || !data.user)
      return response({ error: error?.message ?? "Could not create user" }, 400);

    if (body.role === "student") {
      await adminClient.from("billing_accounts").insert({ student_id: data.user.id });
      if (body.classId) {
        const { data: managedClass } = await adminClient
          .from("classes")
          .select("teacher_id,class_teachers(teacher_id)")
          .eq("id", body.classId)
          .single();
        const teacherParticipates =
          managedClass?.teacher_id === authData.user.id ||
          managedClass?.class_teachers?.some(
            (membership: { teacher_id: string }) => membership.teacher_id === authData.user.id,
          );
        if (caller.role !== "admin" && !teacherParticipates) {
          await adminClient.auth.admin.deleteUser(data.user.id);
          return response({ error: "You can only add students to your own classes" }, 403);
        }
        await adminClient
          .from("class_enrollments")
          .insert({ class_id: body.classId, student_id: data.user.id });
      }
    }

    return response({ user: { id: data.user.id, email: data.user.email } }, 201);
  }

  if (body.action === "update") {
    if (!body.userId) return response({ error: "userId is required" }, 400);
    const { data: target } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", body.userId)
      .single();
    if (!target || !canManageRole(target.role))
      return response({ error: "You cannot update this account" }, 403);

    if (caller.role === "teacher") {
      const { data: memberships } = await adminClient
        .from("class_enrollments")
        .select("classes!inner(teacher_id,class_teachers(teacher_id))")
        .eq("student_id", body.userId);
      const typedMemberships = memberships as unknown as
        | {
            classes: {
              teacher_id: string;
              class_teachers: { teacher_id: string }[];
            } | null;
          }[]
        | null;
      const manageable = typedMemberships?.some(
        (membership) =>
          membership.classes?.teacher_id === authData.user.id ||
          membership.classes?.class_teachers.some(
            (teacher) => teacher.teacher_id === authData.user.id,
          ),
      );
      if (!manageable)
        return response({ error: "This student is not in one of your classes" }, 403);
    }

    const { error } = await adminClient.auth.admin.updateUserById(body.userId, {
      email: body.email.trim().toLowerCase(),
      user_metadata: { full_name: body.fullName.trim(), specialty: body.specialty?.trim() ?? "" },
    });
    if (error) return response({ error: error.message }, 400);
    await adminClient
      .from("profiles")
      .update({
        full_name: body.fullName.trim(),
        email: body.email.trim().toLowerCase(),
        specialty: body.specialty?.trim() || null,
        status: body.status,
      })
      .eq("id", body.userId);
    return response({ user: { id: body.userId, email: body.email } });
  }

  return response({ error: "Unsupported action" }, 400);
});

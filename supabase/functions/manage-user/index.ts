import { createClient } from "npm:@supabase/supabase-js@2.114.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type RequestBody = {
  action: "create" | "update" | "delete";
  userId?: string;
  role?: "student" | "teacher";
  fullName?: string;
  email?: string;
  password?: string;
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
    .select("role,status")
    .eq("id", authData.user.id)
    .single();
  if (callerError || !caller || caller.status !== "active")
    return response({ error: "An active portal account is required" }, 403);

  let body: RequestBody;
  try {
    body = await request.json();
  } catch {
    return response({ error: "Invalid request body" }, 400);
  }

  const canManageRole = (targetRole: "student" | "teacher") =>
    caller.role === "admin" && (targetRole === "student" || targetRole === "teacher");

  if (body.action === "create") {
    if (
      !body.role ||
      !(canManageRole(body.role) || (caller.role === "teacher" && body.role === "student"))
    )
      return response({ error: "You cannot create this account type" }, 403);
    if (!body.fullName?.trim() || !body.email?.trim())
      return response({ error: "Full name and email are required" }, 400);
    if (caller.role === "admin" && (!body.password || body.password.length < 8))
      return response({ error: "Password must contain at least 8 characters" }, 400);

    const { data, error } = await adminClient.auth.admin.createUser({
      email: body.email.trim().toLowerCase(),
      // Teachers share a one-time link. They never choose or learn the account password.
      password:
        caller.role === "teacher" ? `${crypto.randomUUID()}${crypto.randomUUID()}` : body.password,
      email_confirm: true,
      app_metadata: { role: body.role },
      user_metadata: { full_name: body.fullName.trim() },
    });
    if (error || !data.user)
      return response({ error: error?.message ?? "Could not create user" }, 400);

    // `handle_new_user` normally copies this role from Auth metadata. Persist it
    // explicitly as well: an older or misconfigured trigger defaults profiles to
    // `student`, which would put a newly-created teacher in the student directory.
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .update({
        role: body.role,
        full_name: body.fullName.trim(),
        email: body.email.trim().toLowerCase(),
        status: "active",
      })
      .eq("id", data.user.id)
      .select("id, role")
      .single();
    if (profileError || !profile || profile.role !== body.role) {
      // Do not leave an account that the administrator cannot find in the
      // requested directory if profile provisioning failed.
      await adminClient.auth.admin.deleteUser(data.user.id);
      return response(
        { error: profileError?.message ?? "Could not assign the requested account role" },
        500,
      );
    }

    if (caller.role === "teacher") {
      const { error: ownerError } = await adminClient.rpc("record_teacher_created_student", {
        p_teacher: authData.user.id,
        p_student: data.user.id,
      });
      if (ownerError) {
        await adminClient.auth.admin.deleteUser(data.user.id);
        return response({ error: "Could not record student account creator" }, 500);
      }
    }

    if (body.role === "student") {
      await adminClient
        .from("billing_accounts")
        .upsert({ student_id: data.user.id }, { onConflict: "student_id" });
    }

    return response({ user: { id: data.user.id, email: data.user.email } }, 201);
  }

  if (body.action === "update") {
    if (!body.userId) return response({ error: "userId is required" }, 400);
    if (!body.fullName?.trim() || !body.email?.trim())
      return response({ error: "Full name and email are required" }, 400);
    if (body.password && body.password.length < 8)
      return response({ error: "Password must contain at least 8 characters" }, 400);
    const { data: target } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", body.userId)
      .single();
    if (!target || !canManageRole(target.role))
      return response({ error: "You cannot update this account" }, 403);
    const { error } = await adminClient.auth.admin.updateUserById(body.userId, {
      email: body.email.trim().toLowerCase(),
      user_metadata: { full_name: body.fullName.trim() },
      ...(body.password ? { password: body.password } : {}),
      ...(body.status === "paused"
        ? { ban_duration: "876000h" }
        : body.status === "active"
          ? { ban_duration: "none" as const }
          : {}),
    });
    if (error) return response({ error: error.message }, 400);
    const { error: profileError } = await adminClient
      .from("profiles")
      .update({
        full_name: body.fullName.trim(),
        email: body.email.trim().toLowerCase(),
        status: body.status,
      })
      .eq("id", body.userId);
    if (profileError) return response({ error: profileError.message }, 400);
    return response({ user: { id: body.userId, email: body.email } });
  }

  if (body.action === "delete") {
    if (!body.userId) return response({ error: "userId is required" }, 400);
    const { data: target, error: targetError } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", body.userId)
      .single();
    if (targetError || !target || !canManageRole(target.role))
      return response({ error: "You cannot delete this account" }, 403);

    const { error } = await adminClient.auth.admin.deleteUser(body.userId);
    if (error) return response({ error: error.message }, 400);
    return response({ deleted: true, userId: body.userId });
  }

  return response({ error: "Unsupported action" }, 400);
});

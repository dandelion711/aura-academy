import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import { createManageUserHandler, ManageUserError, type ExistingProfile } from "./handler.ts";

Deno.serve(async (request) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publicKey = Deno.env.get("SUPABASE_ANON_KEY");
  const secretKey =
    Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publicKey || !secretKey) {
    return new Response(JSON.stringify({ error: "Server configuration is incomplete" }), {
      status: 500,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Content-Type": "application/json",
      },
    });
  }

  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const handler = createManageUserHandler({
    async authenticate(authorization) {
      const callerClient = createClient(supabaseUrl, publicKey, {
        global: { headers: { Authorization: authorization } },
      });
      const { data, error } = await callerClient.auth.getUser();
      if (error || !data.user) return null;
      return {
        id: data.user.id,
        readOnly: data.user.app_metadata?.lighthouse_audit === true,
      };
    },
    async loadProfile(id) {
      const { data, error } = await adminClient
        .from("profiles")
        .select("id,role,status,full_name,email")
        .eq("id", id)
        .single();
      if (error || !data) return null;
      return data as ExistingProfile;
    },
    async createAuthUser(input) {
      const { data, error } = await adminClient.auth.admin.createUser({
        email: input.email,
        password: input.password,
        email_confirm: true,
        app_metadata: { role: input.role },
        user_metadata: { full_name: input.fullName },
      });
      if (error || !data.user)
        throw new ManageUserError(error?.message ?? "Could not create user", 400);
      return { id: data.user.id, email: data.user.email ?? input.email };
    },
    async deleteAuthUser(id) {
      const { error } = await adminClient.auth.admin.deleteUser(id);
      if (error) throw new ManageUserError(error.message, 400);
    },
    async updateAuthUser(id, input) {
      const { error } = await adminClient.auth.admin.updateUserById(id, {
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.fullName !== undefined ? { user_metadata: { full_name: input.fullName } } : {}),
        ...(input.password ? { password: input.password } : {}),
        ...(input.banDuration !== undefined ? { ban_duration: input.banDuration } : {}),
      });
      if (error) throw new ManageUserError(error.message, 400);
    },
    async updateProfile(id, input) {
      const { data, error } = await adminClient
        .from("profiles")
        .update(input)
        .eq("id", id)
        .select("id, role")
        .single();
      if (error || !data)
        throw new ManageUserError(error?.message ?? "Could not update account profile", 400);
      return data as { id: string; role: string };
    },
    async recordTeacherCreatedStudent(teacherId, studentId) {
      const { error } = await adminClient.rpc("record_teacher_created_student", {
        p_teacher: teacherId,
        p_student: studentId,
      });
      if (error) throw new ManageUserError("Could not record student account creator", 500);
    },
    async ensureBillingAccount(studentId) {
      const { error } = await adminClient
        .from("billing_accounts")
        .upsert({ student_id: studentId }, { onConflict: "student_id" });
      if (error) throw new ManageUserError("Could not initialize student billing account", 500);
    },
    async userHasCourseRecords(userId) {
      const { data, error } = await adminClient.rpc("user_has_course_records", { p_user: userId });
      if (error) throw new ManageUserError("Could not verify account history", 500);
      return data === true;
    },
  });

  return handler(request);
});

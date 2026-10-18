import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import { createLoginLinkHandler, LinkFailure } from "./handler.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const publicKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const secret = Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const options = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};
const admin = createClient(url, secret, options);
async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await admin.rpc(name, args);
  if (error) {
    if (error.message === "admin_required") throw new LinkFailure("admin_required", 403);
    if (error.message === "teacher_unavailable") throw new LinkFailure("teacher_unavailable", 409);
    if (error.message === "student_unavailable") throw new LinkFailure("student_unavailable", 409);
    if (error.message === "issuance_rate_limited")
      throw new LinkFailure("issuance_rate_limited", 429);
    throw new LinkFailure("temporarily_unavailable", 503);
  }
  return data;
}
Deno.serve(
  createLoginLinkHandler({
    authenticate: async (authorization) => {
      if (!/^Bearer\s+\S+$/i.test(authorization)) return null;
      const { data, error } = await admin.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
      // This callback is used only for creation/revocation, not inspection or sign-in.
      if (!error && data.user?.app_metadata?.lighthouse_audit === true)
        throw new LinkFailure("audit_read_only", 403);
      return error ? null : (data.user?.id ?? null);
    },
    issue: (actor, student, hash) =>
      rpc("issue_student_login_link", { p_actor: actor, p_student: student, p_hash: hash }),
    issueTeacher: (actor, teacher, hash) =>
      rpc("issue_teacher_login_link", { p_actor: actor, p_teacher: teacher, p_hash: hash }),
    inspect: (hash) => rpc("inspect_student_login_link", { p_hash: hash }),
    consume: (hash) => rpc("consume_student_login_link", { p_hash: hash }),
    revoke: (actor, id) => rpc("revoke_student_login_link", { p_actor: actor, p_id: id }),
    session: async (student) => {
      const { data: account, error: accountError } = await admin.auth.admin.getUserById(student);
      if (accountError || !account.user?.email) throw new LinkFailure("account_unavailable", 409);
      const { data: link, error: linkError } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: account.user.email,
      });
      if (linkError || link.user?.id !== student || !link.properties?.hashed_token)
        throw new LinkFailure("temporarily_unavailable", 503);
      // A separate client per redemption prevents shared mutable auth state in a
      // warm Edge Function from mixing concurrent students' sessions.
      const client = createClient(url, publicKey, options);
      const { data, error } = await client.auth.verifyOtp({
        type: "email",
        token_hash: link.properties.hashed_token,
      });
      if (error || !data.session || data.session.user.id !== student)
        throw new LinkFailure("temporarily_unavailable", 503);
      return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
    },
  }),
);

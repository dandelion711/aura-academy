import { createClient } from "npm:@supabase/supabase-js@2.114.0";
import { createHandoffHandler, type HandoffRecord } from "./handler.ts";
import { createReceiptCipher } from "./receipt.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const publicKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const secret = Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const options = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};
const admin = createClient(url, secret, options);
const cipher = createReceiptCipher(secret);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function sessionId(jwt: string) {
  const payload = jwt.split(".")[1];
  const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
  return typeof claims.session_id === "string" && uuid.test(claims.session_id)
    ? claims.session_id
    : null;
}
const hasMfa = (user: { factors?: { status: string }[] }) =>
  user.factors?.some((factor) => factor.status === "verified");

Deno.serve(
  createHandoffHandler({
    authenticate: async (authorization) => {
      if (!/^Bearer\s+\S+$/i.test(authorization)) return null;
      const token = authorization.replace(/^Bearer\s+/i, "");
      // Verify first. Decoded claims only identify the already-validated session.
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user || data.user.is_anonymous || hasMfa(data.user)) return null;
      const source = sessionId(token);
      return source ? { user: data.user.id, source } : null;
    },
    manage: async (action, args) => {
      const { data, error } = await admin.rpc("manage_pwa_handoff", { p_action: action, ...args });
      if (error) throw new Error("Handoff storage unavailable");
      return data as HandoffRecord;
    },
    mint: async (user) => {
      const { data: account, error: accountError } = await admin.auth.admin.getUserById(user);
      if (accountError || !account.user?.email || account.user.is_anonymous || hasMfa(account.user))
        throw new Error("Account unavailable for automatic installation");
      const { data: link, error: linkError } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: account.user.email,
      });
      if (linkError || link.user?.id !== user || !link.properties?.hashed_token)
        throw new Error("Session unavailable");
      // Each exchange owns a fresh Auth client; never mix mutable sessions between users.
      const client = createClient(url, publicKey, options);
      const { data, error } = await client.auth.verifyOtp({
        type: "email",
        token_hash: link.properties.hashed_token,
      });
      if (error || !data.session || data.session.user.id !== user)
        throw new Error("Session unavailable");
      const id = sessionId(data.session.access_token);
      if (!id) throw new Error("Session unavailable");
      return {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        session_id: id,
      };
    },
    discard: async (token) => {
      await admin.auth.admin.signOut(token, "local");
    },
    seal: async (tokens) => (await cipher).seal(tokens),
    open: async (receipt) => (await cipher).open(receipt),
  }),
);

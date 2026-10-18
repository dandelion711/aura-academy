import { randomBytes } from "node:crypto";
import { openSync, closeSync, writeFileSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

export const roles = ["student", "teacher", "admin"];

export async function provisionAccounts(client, accounts) {
  const created = [];
  try {
    for (const account of accounts) {
      const { data, error } = await client.auth.admin.createUser({
        email: account.email,
        password: account.password,
        email_confirm: true,
        app_metadata: { role: account.role, lighthouse_audit: true },
        user_metadata: { full_name: `Lighthouse ${account.role}` },
      });
      if (error || !data.user)
        throw new Error(`Could not create the ${account.role} audit account.`);
      created.push(data.user.id);
      const { data: profile, error: profileError } = await client
        .from("profiles")
        .update({
          role: account.role,
          status: "active",
          full_name: `Lighthouse ${account.role}`,
          email: account.email,
        })
        .eq("id", data.user.id)
        .select("id,role,status")
        .single();
      if (profileError || profile?.role !== account.role || profile?.status !== "active") {
        throw new Error(`Could not activate the ${account.role} audit profile.`);
      }
    }
  } catch (error) {
    const cleanup = await Promise.allSettled(created.map((id) => client.auth.admin.deleteUser(id)));
    if (cleanup.some((result) => result.status === "rejected" || result.value.error)) {
      throw new Error(
        `${error.message} Some new audit accounts could not be rolled back; review Supabase Auth users.`,
      );
    }
    throw error;
  }
}

async function main() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Set SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) locally. The public browser key cannot create accounts.",
    );
  }
  const domain = process.env.LHCI_EMAIL_DOMAIN;
  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
    throw new Error("Set LHCI_EMAIL_DOMAIN to your audit accounts' email domain.");
  }
  const accounts = roles.map((role) => ({
    role,
    email: `lighthouse-${role}@${domain.toLowerCase()}`,
    password: randomBytes(32).toString("base64url"),
  }));
  // Reserve a private, Git-ignored file before creating accounts. Never overwrite credentials.
  const output = ".env.lighthouse.local";
  const fd = openSync(output, "wx", 0o600);
  try {
    // Save credentials first so even an interrupted request cannot orphan an unknown password.
    writeFileSync(
      fd,
      accounts
        .flatMap(({ role, email, password }) => [
          `LHCI_${role.toUpperCase()}_EMAIL=${email}`,
          `LHCI_${role.toUpperCase()}_PASSWORD=${password}`,
        ])
        .join("\n") + "\n",
    );
  } finally {
    closeSync(fd);
  }
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  try {
    await provisionAccounts(client, accounts);
  } catch (error) {
    // Keep the file if cleanup may have failed; it is the only copy of the generated passwords.
    if (!error.message.includes("could not be rolled back")) unlinkSync(output);
    throw error;
  }
  console.log(
    `Created active student, teacher, and admin audit accounts. Credentials are in ${output} (mode 0600); no key is stored there.`,
  );
  console.log(
    "Upload its six entries as repository Actions secrets using gh secret set --env-file .env.lighthouse.local, then run Lighthouse CI.",
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

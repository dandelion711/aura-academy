import { canUseSupabase, supabase } from "./supabase";
import { studentSignInUrl } from "./student-login-message";

export type LoginLinkState = "valid" | "expired" | "used" | "revoked" | "invalid" | "unavailable";
export type LoginLinkInfo = { state: LoginLinkState; expires_at?: string; display_name?: string };
export type CreatedLoginLink = { id: string; url: string; expires_at: string };
export class LoginLinkError extends Error {
  constructor(public code: string) {
    super(code);
  }
}
const messages: Record<string, string> = {
  admin_required: "Only active administrators and authorized teachers can manage sign-in links.",
  authentication_required: "Sign in again to manage sign-in links.",
  teacher_unavailable: "Sign-in links are available for active teachers only.",
  student_unavailable: "Sign-in links are available for active students only.",
  issuance_rate_limited: "Too many links were created. Try again later.",
};
export function loginLinkErrorMessage(error: unknown) {
  return error instanceof LoginLinkError
    ? (messages[error.code] ??
        "Unable to check this link. Try again or sign in with your password.")
    : "Unable to check this link. Try again or sign in with your password.";
}
export function readLoginLinkToken(hash: string) {
  const token = new URLSearchParams(hash.replace(/^#/, "")).get("token");
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}
export function loginLinkUrl(origin: string, token: string) {
  // The fragment is not sent in the initial HTTP request or in referrers.
  const url = new URL("/sign-in", origin);
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}
async function publicRequest(action: "inspect" | "redeem", token: string) {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = (
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY
  )?.trim();
  if (!url || !key) throw new LoginLinkError("temporarily_unavailable");
  const response = await fetch(`${url}/functions/v1/student-login-link`, {
    method: "POST",
    cache: "no-store",
    credentials: "omit",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ action, token }),
  });
  const data = await response.json();
  if (!response.ok || data.error) throw new LoginLinkError(data.error ?? "temporarily_unavailable");
  return data;
}
export async function inspectLoginLink(token: string): Promise<LoginLinkInfo> {
  return publicRequest("inspect", token);
}
export async function redeemLoginLink(
  token: string,
): Promise<{ access_token: string; refresh_token: string }> {
  const data = await publicRequest("redeem", token);
  if (data.state !== "valid" || !data.session?.access_token || !data.session?.refresh_token) {
    throw new LoginLinkError(data.state ?? "temporarily_unavailable");
  }
  return data.session;
}
async function adminRequest(body: Record<string, string>) {
  if (!canUseSupabase() || !supabase)
    throw new Error("Sign-in links are unavailable in preview mode.");
  const { data, error } = await supabase.functions.invoke("student-login-link", { body });
  if (error) {
    let code = "temporarily_unavailable";
    try {
      code = (await error.context?.json())?.error ?? code;
    } catch {
      /* Transport failure. */
    }
    throw new LoginLinkError(code);
  }
  if (data?.error) throw new LoginLinkError(data.error);
  return data;
}
export async function createStudentLoginLink(studentId: string): Promise<CreatedLoginLink> {
  const data = await adminRequest({ action: "create", studentId });
  return {
    id: data.id,
    expires_at: data.expires_at,
    url: studentSignInUrl(data.token),
  };
}
export async function createTeacherLoginLink(teacherId: string): Promise<CreatedLoginLink> {
  const data = await adminRequest({ action: "createTeacher", teacherId });
  return { id: data.id, expires_at: data.expires_at, url: studentSignInUrl(data.token) };
}
export async function revokeStudentLoginLink(id: string) {
  await adminRequest({ action: "revoke", id });
}

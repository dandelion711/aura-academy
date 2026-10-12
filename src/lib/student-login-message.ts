export const STUDENT_LOGIN_ORIGIN = "https://aura-academy.uk";

export function studentSignInUrl(token: string): string {
  const url = new URL("/sign-in", STUDENT_LOGIN_ORIGIN);
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}

/** Normalize cached links too, including links generated during local development. */
export function canonicalStudentSignInUrl(link: string): string {
  const token = new URL(link).hash.replace(/^#/, "");
  const value = new URLSearchParams(token).get("token");
  if (!value) throw new Error("Missing sign-in token");
  return studentSignInUrl(value);
}

export function studentLoginMessage(
  credentials: { email: string; password: string },
  link: string,
): string {
  return `Login: ${credentials.email}\nPassword: ${credentials.password}\n${canonicalStudentSignInUrl(link)}`;
}

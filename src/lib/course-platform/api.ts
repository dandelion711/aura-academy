import { supabase, canUseSupabase } from "../supabase";
import type { State, Command, AccountSummary, preview } from "./domain";
export type Review = Omit<ReturnType<typeof preview>, "next"> & { token: string };
async function call(body: Record<string, unknown>) {
  if (!supabase || !canUseSupabase())
    throw new Error("Sign in to manage courses. Demo mode does not change billing.");
  const { data, error } = await supabase.functions.invoke("course-platform", { body });
  if (error) {
    let message = error.message;
    try {
      const detail = await error.context?.json();
      if (detail?.error) message = detail.error;
    } catch {
      /* Preserve transport error. */
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
export type CoursePortalSnapshot = {
  state: State;
  balances: AccountSummary[];
  now: string;
  unpricedCourseIds?: string[];
  people?: { id: string; name: string; role: string }[];
  identities: Record<string, string>;
  meetingUrls?: Record<string, string>;
};
export async function loadCourses(): Promise<CoursePortalSnapshot> {
  return call({ action: "load" });
}
export async function reviewCourses(commands: Command[]): Promise<Review> {
  return call({ action: "preview", commands });
}
export async function applyCourses(
  commands: Command[],
  token: string,
  acknowledgeIssues: boolean,
): Promise<{ state: State; balances: AccountSummary[] }> {
  return call({ action: "apply", commands, token, acknowledgeIssues });
}
export async function saveCourseDraft(id: string, commands: Command[], remove = false) {
  return call({ action: "draft", id, commands, remove });
}

export async function deleteCourseDraft(id: string) {
  return call({ action: "draft", id, commands: [], remove: true });
}

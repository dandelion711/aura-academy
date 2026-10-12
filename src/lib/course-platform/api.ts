import { supabase, canUseSupabase } from "../supabase";
import { portalRequestError } from "../request-error";
import { authenticatedRead } from "../authenticated-read";
import type { State, Command, AccountSummary, preview } from "./domain";
export type Review = Omit<ReturnType<typeof preview>, "next"> & { token: string };
async function call(body: Record<string, unknown>) {
  if (!supabase || !canUseSupabase())
    throw new Error("Sign in to manage courses. Demo mode does not change billing.");
  // This project's database is in Frankfurt. Keep the function's multiple
  // database round trips in that region rather than crossing continents.
  // Use the routing query parameter: the SDK's region option also adds an
  // x-region header, which the existing function's CORS policy does not allow.
  const { data, error } = await supabase.functions.invoke(
    "course-platform?forceFunctionRegion=eu-central-1",
    { body },
  );
  if (error) {
    let message = error.message;
    try {
      const detail = await error.context?.json();
      if (detail?.error) message = detail.error;
    } catch {
      /* Preserve transport error. */
    }
    throw portalRequestError(
      { message, code: error.context?.status ? `HTTP ${error.context.status}` : undefined },
      "Courses",
    );
  }
  if (data?.error) throw portalRequestError(data.error, "Courses");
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
let sessionRecovery: Promise<void> | null = null;
export async function loadCourses(): Promise<CoursePortalSnapshot> {
  return authenticatedRead(
    () => call({ action: "load" }),
    () => {
      // Concurrent readers share recovery; only an explicitly rejected session
      // is cleared. Transient failures retain the loaded workspace.
      sessionRecovery ??= supabase!.auth
        .getSession()
        .then(async ({ data: previous }) => {
          const { error, data } = await supabase!.auth.refreshSession();
          if (error) {
            if (
              [
                "refresh_token_not_found",
                "refresh_token_already_used",
                "session_not_found",
                "session_expired",
              ].includes(error.code ?? "")
            ) {
              const { data: current } = await supabase!.auth.getSession();
              // A failed recovery for an old account must not sign out a new one.
              if (
                previous.session &&
                current.session?.access_token === previous.session.access_token
              )
                await supabase!.auth.signOut({ scope: "local" });
            }
            throw portalRequestError(error, "Session");
          }
          if (!data.session) throw portalRequestError("Sign in to continue", "Session");
        })
        .finally(() => {
          sessionRecovery = null;
        });
      return sessionRecovery;
    },
  );
}
export async function reviewCourses(commands: Command[]): Promise<Review> {
  return call({ action: "preview", commands });
}
export async function findCohortStudents(courseId: string | undefined, query: string) {
  const result = await call({ action: "students", courseId, query });
  return result.students as { id: string; name: string; status: string }[];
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

export async function eraseCourse(
  courseId: string,
  revision: number,
  confirmation: string,
): Promise<{
  state: State;
  balances: AccountSummary[];
}> {
  return call({ action: "erase", courseId, revision, confirmation });
}

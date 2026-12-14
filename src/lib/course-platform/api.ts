import type { AttendanceDelta } from "./attendance.ts";
import type { PortalReadScope } from "./read-scope.ts";
import { supabase, canUseSupabase } from "../supabase";
import { portalRequestError } from "../request-error";
import { authenticatedRead } from "../authenticated-read";
import { createInFlightRead } from "../in-flight-read.ts";
import { courseFunctionError } from "./function-error";
import type { State, Command, AccountSummary, preview } from "./domain";
import type { TeacherStudentBilling } from "./teacher-billing";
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
  if (error) throw await courseFunctionError(error);
  if (data?.error) throw portalRequestError(data.error, "Courses");
  return data;
}
export type CoursePortalSnapshot = {
  state: State;
  deferredCourseIds?: string[];
  cohortTeachers?: Record<string, string[]>;
  balances: AccountSummary[];
  studentBilling?: TeacherStudentBilling[];
  now: string;
  unpricedCourseIds?: string[];
  people?: { id: string; name: string; role: string; status?: string }[];
  identities: Record<string, string>;
  meetingUrls?: Record<string, string>;
};
let sessionRecovery: Promise<void> | null = null;
const courseReads = createInFlightRead<CoursePortalSnapshot>();
export async function loadCourses(
  scope: PortalReadScope = "current",
  courseIds?: string[],
): Promise<CoursePortalSnapshot> {
  if (!supabase || !canUseSupabase()) return readCourses(scope, courseIds);
  const { data, error } = await supabase.auth.getSession();
  if (error) throw portalRequestError(error, "Session");
  // This is a pending-request key, not an authorization decision. The backend
  // still verifies Auth and current permissions. Token changes isolate sessions.
  if (!data.session) return readCourses(scope, courseIds);
  const result = await courseReads.read(
    `${data.session.access_token}/${scope}/${JSON.stringify(courseIds ?? null)}`,
    () => readCourses(scope, courseIds),
  );
  return structuredClone(result);
}
async function readCourses(
  scope: PortalReadScope,
  courseIds?: string[],
): Promise<CoursePortalSnapshot> {
  return authenticatedRead(
    () => call({ action: "load", scope, courseIds }),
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
async function mutate(body: Record<string, unknown>) {
  courseReads.invalidate();
  try {
    return await call(body);
  } finally {
    // A timeout may still have committed. Never reuse an earlier pending read.
    courseReads.invalidate();
  }
}
export async function reviewCourses(commands: Command[]): Promise<Review> {
  return call({ action: "preview", commands });
}
export async function findCohortStudents(courseId: string | undefined, query: string) {
  const result = await call({ action: "students", courseId, query });
  return result.students as { id: string; name: string; status: string }[];
}
export type { AttendanceDelta };
export async function recordAttendance(commands: Command[]): Promise<AttendanceDelta> {
  return mutate({ action: "attendance", commands });
}
export async function applyCourses(
  commands: Command[],
  token: string,
  acknowledgeIssues: boolean,
): Promise<{ state: State; balances: AccountSummary[] }> {
  return mutate({ action: "apply", commands, token, acknowledgeIssues });
}
export async function saveCourseDraft(id: string, commands: Command[], remove = false) {
  return mutate({ action: "draft", id, commands, remove });
}

export async function deleteCourseDraft(id: string) {
  return mutate({ action: "draft", id, commands: [], remove: true });
}

export async function eraseCourse(
  courseId: string,
  revision: number,
  confirmation: string,
): Promise<{
  state: State;
  balances: AccountSummary[];
}> {
  return mutate({ action: "erase", courseId, revision, confirmation });
}

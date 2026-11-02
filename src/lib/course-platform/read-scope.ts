import { isInactiveCohort } from "../cohort-status.ts";
import type { State } from "./domain.ts";

export type PortalReadScope = "current" | "history";

/** Apply only AFTER authorization. Canonical state and wallet calculations stay complete. */
export function scopePortalState(
  authorized: State,
  scope: PortalReadScope,
  requestedCourseIds?: readonly string[],
) {
  const deferredCourseIds =
    scope === "current" || requestedCourseIds !== undefined
      ? authorized.courses
          .filter(
            (course) =>
              isInactiveCohort(course.status) &&
              (scope === "current" || !requestedCourseIds?.includes(course.id)),
          )
          .map((course) => course.id)
      : [];
  const deferred = new Set(deferredCourseIds);
  const cohortTeachers = Object.fromEntries(
    authorized.courses.map((course) => [
      course.id,
      [
        ...new Set([
          ...authorized.plans
            .filter((plan) => plan.courseId === course.id)
            .flatMap((plan) => plan.teachers),
          ...authorized.sessions
            .filter((lesson) => lesson.courseId === course.id)
            .flatMap((lesson) => lesson.teachers),
        ]),
      ],
    ]),
  );
  if (scope === "history" && requestedCourseIds === undefined)
    return { state: authorized, deferredCourseIds, cohortTeachers };
  const loaded = <T extends { courseId: string }>(records: T[]) =>
    records.filter((row) => !deferred.has(row.courseId));
  return {
    deferredCourseIds,
    cohortTeachers,
    state: {
      ...authorized,
      // Headers and membership are the index used to discover and authorize history.
      plans: loaded(authorized.plans),
      sessions: loaded(authorized.sessions),
      terms: loaded(authorized.terms),
      obligations: loaded(authorized.obligations),
      rates: loaded(authorized.rates),
      earnings: loaded(authorized.earnings),
      // A multi-cohort receipt must never be partially rewritten in a read response.
      // Current account totals are supplied separately, computed from the full wallet.
      events: authorized.events.filter(
        (event) => !event.legs.some((leg) => deferred.has(leg.courseId)),
      ),
      audit: [],
      drafts: [],
      outbox: [],
    },
  };
}

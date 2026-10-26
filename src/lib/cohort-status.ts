/** Cohort lifecycle shared by the course engine, portals, and certificates. */
export const COHORT_STATUSES = ["draft", "active", "finished", "archived"] as const;
export type CohortStatus = (typeof COHORT_STATUSES)[number];

export function isInactiveCohort(status: CohortStatus) {
  return status === "finished" || status === "archived";
}

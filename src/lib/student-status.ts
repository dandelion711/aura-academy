// Older snapshots and demo people may not carry account status yet.
// Only an explicitly inactive account should be hidden; enrollment pauses are separate.
export function isInactiveStudent(status?: string | null) {
  return Boolean(status && status !== "active");
}

export const PORTAL_FOCUS_FRESHNESS_MS = 30_000;
export const PORTAL_POLL_FRESHNESS_MS = 5 * 60_000;

// The workspace loads independently on mount. Notification polling continues
// every minute; only full workspace invalidations use these freshness bounds.
export function createPortalFreshness(now: () => number = () => Date.now()) {
  let lastRefresh = now();
  return {
    due(source: "focus" | "poll") {
      const age = now() - lastRefresh;
      return (
        age < 0 ||
        age >= (source === "focus" ? PORTAL_FOCUS_FRESHNESS_MS : PORTAL_POLL_FRESHNESS_MS)
      );
    },
    refreshed() {
      lastRefresh = now();
    },
  };
}

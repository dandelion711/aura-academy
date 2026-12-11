/** Restrict external requests to browser push services; never accept arbitrary URLs. */
export function isPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      url.pathname !== "/" &&
      endpoint.length <= 2048 &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com)$/.test(
        url.hostname,
      )
    );
  } catch {
    return false;
  }
}

export function portalPushPath(target: Record<string, unknown> | null, notificationId?: string) {
  const params = new URLSearchParams();
  for (const key of ["view", "cohort", "report", "lesson", "announcement", "paid_through"]) {
    const value = target?.[key];
    if (typeof value === "string" && value.length <= 80) {
      params.set(key, value);
      if (params.toString().length > 1024) params.delete(key);
    }
  }
  if (target?.evaluation === "midterm" || target?.evaluation === "final") {
    params.set("evaluation", target.evaluation);
  }
  if (
    typeof notificationId === "string" &&
    notificationId.length > 0 &&
    notificationId.length <= 80 &&
    /^[a-zA-Z0-9_-]+$/.test(notificationId)
  ) {
    params.set("notice", notificationId);
    if (params.toString().length > 1024) params.delete("notice");
  }
  return params.size ? `/portal?${params}` : "/portal";
}

export function deliveryResult(status?: number): "expired" | "retry" | "failed" {
  if (status === 404 || status === 410) return "expired";
  if (
    !status ||
    status === 408 ||
    status === 429 ||
    status === 401 ||
    status === 403 ||
    status >= 500
  )
    return "retry";
  return "failed";
}

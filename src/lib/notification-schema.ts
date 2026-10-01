type ApiError = { code?: string; message?: string };

// Only missing schema objects qualify: auth, network, and other query errors must surface.
export function isMissingSchema(error: ApiError | null | undefined, resource: string) {
  return Boolean(
    error &&
    ["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"].includes(error.code ?? "") &&
    error.message?.includes(resource),
  );
}

export function notificationErrorMessage(error: ApiError): string {
  const resources = [
    "notifications",
    "monthly_report_versions",
    "cohort_report_versions",
    "monthly_report_progress",
    "save_subject_evaluation",
    "reconcile_monthly_report",
    "notification_health",
  ];
  return resources.some((resource) => isMissingSchema(error, resource))
    ? "Notifications and monthly reports are not enabled yet. The rest of the portal is available."
    : (error.message ?? "The request could not be completed");
}

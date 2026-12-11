import { shellMessages } from "@/i18n/shell-messages";
import { PortalLanguageScope } from "@/i18n/PortalI18n";
import { NotificationProvider } from "@/context/NotificationProvider";
import type { PortalLocation } from "@/lib/notifications";
import { lazy, Suspense, useEffect, useLayoutEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthProvider";
import { usePortalStartupReady } from "@/hooks/use-portal-startup-ready";
import { useLocale } from "@/i18n/LocaleProvider";
import { Button } from "@/components/ui/button";

// Paint the startup screen and restore the account before loading its dashboard.
const StudentPortal = lazy(() =>
  import("@/components/portal/StudentPortal").then((module) => ({ default: module.StudentPortal })),
);
const StaffPortal = lazy(() =>
  import("@/components/portal/StaffPortal").then((module) => ({ default: module.StaffPortal })),
);

function PortalDashboard({ student, onReady }: { student: boolean; onReady: () => void }) {
  // This commits only once the lazy dashboard has resolved, before the next paint.
  useLayoutEffect(onReady, [onReady]);
  return student ? <StudentPortal /> : <StaffPortal />;
}

export const Route = createFileRoute("/portal")({
  validateSearch: (search: Record<string, unknown>): PortalLocation => {
    const result: PortalLocation = {};
    for (const key of [
      "view",
      "report",
      "lesson",
      "announcement",
      "paid_through",
      "cohort",
      "notice",
    ] as const) {
      if (typeof search[key] === "string" && search[key].length <= 80) result[key] = search[key];
    }
    if (search.evaluation === "midterm" || search.evaluation === "final")
      result.evaluation = search.evaluation;
    if (search.exam === "midterm" || search.exam === "final") result.exam = search.exam;
    return result;
  },
  head: () => ({
    meta: [
      { title: "Learning Center — Aura Academy" },
      { name: "robots", content: "noindex, nofollow" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { name: "theme-color", media: "(prefers-color-scheme: light)", content: "#0756bd" },
      { name: "theme-color", media: "(prefers-color-scheme: dark)", content: "#09182d" },
    ],
  }),
  component: PortalPage,
});

function PortalPage() {
  const navigate = useNavigate();
  const { user, loading, canRetryProfile, retryProfile } = useAuth();
  const { locale } = useLocale();
  const accountKey = user ? `${user.id}:${user.role}` : null;
  const dashboardReady = usePortalStartupReady();

  useEffect(() => {
    if (!loading && !user && !canRetryProfile) void navigate({ to: "/login" });
  }, [loading, navigate, user, canRetryProfile]);

  if (!loading && !user && canRetryProfile) {
    return (
      <div className="aura-startup" role="status" aria-live="polite">
        <p>{shellMessages["Could not load your account. Try again or sign in again."][locale]}</p>
        <Button onClick={() => void retryProfile()} className="mt-4 min-h-11">
          {shellMessages["Try again"][locale]}
        </Button>
        <Link to="/login" className="mt-3 inline-flex min-h-11 items-center text-sm underline">
          {shellMessages["Back to sign in"][locale]}
        </Link>
      </div>
    );
  }

  return (
    <>
      {!loading && user && (
        <PortalLanguageScope enabled={user.role === "student" || user.role === "teacher"}>
          <NotificationProvider key={accountKey}>
            <Suspense fallback={null}>
              <PortalDashboard student={user.role === "student"} onReady={dashboardReady} />
            </Suspense>
          </NotificationProvider>
        </PortalLanguageScope>
      )}
    </>
  );
}

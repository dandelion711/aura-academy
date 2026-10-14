import { PortalLanguageScope } from "@/i18n/PortalI18n";
import { NotificationProvider } from "@/context/NotificationProvider";
import type { PortalLocation } from "@/lib/notifications";
import { lazy, Suspense, useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthProvider";
import { PortalStartup } from "@/components/pwa/PortalStartup";
import { useI18n } from "@/i18n/I18nProvider";
import { Button } from "@/components/ui/button";

// Paint the startup screen and restore the account before loading its dashboard.
const StudentPortal = lazy(() =>
  import("@/components/portal/StudentPortal").then((module) => ({ default: module.StudentPortal })),
);
const StaffPortal = lazy(() =>
  import("@/components/portal/StaffPortal").then((module) => ({ default: module.StaffPortal })),
);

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
    ] as const) {
      if (typeof search[key] === "string" && search[key].length <= 80) result[key] = search[key];
    }
    if (search.evaluation === "midterm" || search.evaluation === "final")
      result.evaluation = search.evaluation;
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
      { name: "theme-color", content: "#f3f6fa" },
    ],
  }),
  component: PortalPage,
});

function PortalPage() {
  const navigate = useNavigate();
  const { user, loading, canRetryProfile, retryProfile } = useAuth();
  const { locale } = useI18n();
  const startup = (
    <PortalStartup
      label={locale === "ru" ? "Открываем учебный портал…" : "Opening your learning center…"}
    />
  );

  useEffect(() => {
    if (!loading && !user && !canRetryProfile) void navigate({ to: "/login" });
  }, [loading, navigate, user, canRetryProfile]);

  if (!loading && !user && canRetryProfile) {
    return (
      <div className="aura-startup" role="status" aria-live="polite">
        <p>
          {locale === "ru"
            ? "Не удалось загрузить учётную запись. Попробуйте ещё раз или войдите другим способом."
            : "Could not load your account. Try again or sign in another way."}
        </p>
        <Button onClick={() => void retryProfile()} className="mt-4 min-h-11">
          {locale === "ru" ? "Повторить попытку" : "Try again"}
        </Button>
        <Link to="/login" className="mt-3 inline-flex min-h-11 items-center text-sm underline">
          {locale === "ru" ? "Войти другим способом" : "Sign in another way"}
        </Link>
      </div>
    );
  }

  if (loading || !user) {
    return startup;
  }

  return (
    <PortalLanguageScope enabled={user.role === "student" || user.role === "teacher"}>
      <NotificationProvider key={`${user.id}:${user.role}`}>
        <Suspense fallback={startup}>
          {user.role === "student" ? <StudentPortal /> : <StaffPortal />}
        </Suspense>
      </NotificationProvider>
    </PortalLanguageScope>
  );
}

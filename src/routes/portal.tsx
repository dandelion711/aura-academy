import { PortalLanguageScope } from "@/i18n/PortalI18n";
import { NotificationProvider } from "@/context/NotificationProvider";
import type { PortalLocation } from "@/lib/notifications";
import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthProvider";
import { StudentPortal } from "@/components/portal/StudentPortal";
import { StaffPortal } from "@/components/portal/StaffPortal";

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
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) void navigate({ to: "/login" });
  }, [loading, navigate, user]);

  if (loading || !user) {
    return (
      <div className="portal-surface flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-sky-700" />
      </div>
    );
  }

  return (
    <PortalLanguageScope enabled={user.role === "student" || user.role === "teacher"}>
      <NotificationProvider key={`${user.id}:${user.role}`}>
        {user.role === "student" ? <StudentPortal /> : <StaffPortal />}
      </NotificationProvider>
    </PortalLanguageScope>
  );
}

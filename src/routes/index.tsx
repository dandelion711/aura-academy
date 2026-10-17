import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthProvider";
import { useI18n } from "@/i18n/I18nProvider";
import { PortalStartup } from "@/components/pwa/PortalStartup";

export const Route = createFileRoute("/")({
  component: EntryPage,
});

function EntryPage() {
  const { user, loading, canRetryProfile } = useAuth();
  const { locale } = useI18n();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading) {
      void navigate({ to: user || canRetryProfile ? "/portal" : "/login", replace: true });
    }
  }, [loading, user, canRetryProfile, navigate]);
  return (
    <PortalStartup
      label={locale === "ru" ? "Открываем учебный портал…" : "Opening your learning center…"}
    />
  );
}

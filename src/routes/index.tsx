import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthProvider";

export const Route = createFileRoute("/")({
  component: EntryPage,
});

function EntryPage() {
  const { user, loading, canRetryProfile } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading) {
      void navigate({ to: user || canRetryProfile ? "/portal" : "/login", replace: true });
    }
  }, [loading, user, canRetryProfile, navigate]);
  return null;
}

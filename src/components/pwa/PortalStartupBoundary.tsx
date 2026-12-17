import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthProvider";
import { PortalStartup } from "./PortalStartup";

import { StartupReadyContext, studentPreviewRetryKey } from "@/hooks/use-portal-startup-ready";

/** Own the loader above the entry → portal redirect so its DOM and timelines survive. */
export function PortalStartupBoundary({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { user, loading, canRetryProfile, demoMode } = useAuth();
  const accountKey = user ? `${user.id}:${user.role}` : null;
  const [readyAccount, setReadyAccount] = useState<string | null>(null);
  const [failedAccount, setFailedAccount] = useState<string | null>(null);
  const dashboardReady = useCallback(() => {
    setFailedAccount(null);
    setReadyAccount(accountKey);
    if (demoMode && user?.role === "student") {
      try {
        sessionStorage.removeItem(studentPreviewRetryKey);
      } catch {
        // Storage can be unavailable in private browsing.
      }
    }
  }, [accountKey, demoMode, user?.role]);
  const onError = useCallback(() => setFailedAccount(accountKey), [accountKey]);
  const startingStudentPreview =
    pathname === "/portal" && demoMode && user?.role === "student" && readyAccount !== accountKey;
  const startupRoute = pathname === "/" || pathname === "/portal";
  const [initialStartup, setInitialStartup] = useState(startupRoute);
  const accountError = !loading && !user && canRetryProfile;

  useEffect(() => {
    if (!startupRoute) {
      setReadyAccount(null);
      setFailedAccount(null);
      setInitialStartup(false);
    }
  }, [startupRoute]);

  return (
    <StartupReadyContext.Provider
      value={{ onReady: dashboardReady, onError, startingStudentPreview }}
    >
      {startupRoute && !accountError && (!failedAccount || failedAccount !== accountKey) && (
        <PortalStartup
          initialLoad={initialStartup}
          ready={pathname === "/portal" && !loading && !!user && readyAccount === accountKey}
        />
      )}
      {children}
    </StartupReadyContext.Provider>
  );
}

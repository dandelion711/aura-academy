import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/context/AuthProvider";
import { PortalStartup } from "./PortalStartup";

import { StartupReadyContext } from "@/hooks/use-portal-startup-ready";

/** Own the loader above the entry → portal redirect so its DOM and timelines survive. */
export function PortalStartupBoundary({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { user, loading, canRetryProfile } = useAuth();
  const accountKey = user ? `${user.id}:${user.role}` : null;
  const [readyAccount, setReadyAccount] = useState<string | null>(null);
  const dashboardReady = useCallback(() => setReadyAccount(accountKey), [accountKey]);
  const startupRoute = pathname === "/" || pathname === "/portal";
  const [initialStartup, setInitialStartup] = useState(startupRoute);
  const accountError = !loading && !user && canRetryProfile;

  useEffect(() => {
    if (!startupRoute) {
      setReadyAccount(null);
      setInitialStartup(false);
    }
  }, [startupRoute]);

  return (
    <StartupReadyContext.Provider value={dashboardReady}>
      {startupRoute && !accountError && (
        <PortalStartup
          initialLoad={initialStartup}
          ready={pathname === "/portal" && !loading && !!user && readyAccount === accountKey}
        />
      )}
      {children}
    </StartupReadyContext.Provider>
  );
}

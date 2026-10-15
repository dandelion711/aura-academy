import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";
import type { PortalLocation } from "@/lib/notifications";

export type PortalNavigationOptions = { resetScroll?: boolean };

export function usePortalLocation() {
  const location = useSearch({ strict: false }) as PortalLocation;
  const navigate = useNavigate();
  const open = useCallback(
    (target: PortalLocation, options?: PortalNavigationOptions) => {
      void navigate({ to: "/portal", search: target, ...options });
    },
    [navigate],
  );
  const setActive = useCallback(
    (view: string, options?: PortalNavigationOptions) => open({ view }, options),
    [open],
  );
  return { location, active: location.view ?? "overview", setActive, open };
}

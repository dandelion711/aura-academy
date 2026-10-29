import { useNavigate, useSearch } from "@tanstack/react-router";
import { createContext, useCallback, useContext } from "react";
import type { PortalLocation } from "@/lib/notifications";

export type PortalNavigationOptions = { resetScroll?: boolean; replace?: boolean };

export type PortalNavigation = {
  location: PortalLocation;
  active: string;
  open: (target: PortalLocation, options?: PortalNavigationOptions) => void;
  setActive: (view: string, options?: PortalNavigationOptions) => void;
};

export const PortalNavigationContext = createContext<PortalNavigation | null>(null);

export function usePortalLocation(): PortalNavigation {
  const localNavigation = useContext(PortalNavigationContext);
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
  return localNavigation ?? { location, active: location.view ?? "overview", setActive, open };
}

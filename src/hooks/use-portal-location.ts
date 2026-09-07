import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";
import type { PortalLocation } from "@/lib/notifications";

export function usePortalLocation() {
  const location = useSearch({ strict: false }) as PortalLocation;
  const navigate = useNavigate();
  const open = useCallback(
    (target: PortalLocation) => {
      void navigate({ to: "/portal", search: target });
    },
    [navigate],
  );
  const setActive = useCallback((view: string) => open({ view }), [open]);
  return { location, active: location.view ?? "overview", setActive, open };
}

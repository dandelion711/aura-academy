import { useAuth } from "@/context/AuthProvider";
import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";

/** Keep the material separate so appearance changes never replace a widget's controls. */
export function OverviewWidgetMaterial() {
  const { user } = useAuth();
  const enabled = usePortalMaterialEnabled();
  return user?.role === "student" && enabled ? (
    <div aria-hidden="true" className="overview-widget-material" />
  ) : null;
}

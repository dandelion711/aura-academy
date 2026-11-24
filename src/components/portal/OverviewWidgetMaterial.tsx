import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";

/** Keep the material separate so appearance changes never replace a widget's controls. */
export function OverviewWidgetMaterial() {
  const enabled = usePortalMaterialEnabled();
  return enabled ? <div aria-hidden="true" className="overview-widget-material" /> : null;
}

import { GlassSurface } from "@/components/ui/portal-glass";
import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";

/** Keep the material separate so loading Glisse never replaces a widget's controls. */
export function OverviewWidgetMaterial() {
  const enabled = usePortalMaterialEnabled();
  return enabled ? <GlassSurface aria-hidden="true" className="overview-widget-material" /> : null;
}

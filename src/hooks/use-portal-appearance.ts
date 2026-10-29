import { useSyncExternalStore } from "react";

export type PortalAppearance = "glass" | "classic";
export const portalAppearanceKey = "aura-portal-appearance";

function snapshot(): PortalAppearance {
  try {
    const saved = localStorage.getItem(portalAppearanceKey);
    return saved === "classic" || saved === "glass" ? saved : "glass";
  } catch {
    return "glass";
  }
}

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener("storage", listener);
  };
}

export function usePortalAppearance() {
  return useSyncExternalStore(subscribe, snapshot, () => "glass" as const);
}

// Resolve the browser preference before loading an optional effect module.
// The server still lays out the default glass chrome without mounting Glisse.
export function usePortalMaterialEnabled() {
  return useSyncExternalStore(subscribe, snapshot, () => "classic" as const) === "glass";
}

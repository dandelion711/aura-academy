import { useSyncExternalStore } from "react";

export type PortalAppearance = "glass" | "classic";
export const portalAppearanceKey = "aura-portal-appearance";
const changeEvent = "aura-portal-appearance-change";
let memoryPreference: PortalAppearance | undefined;

function snapshot(): PortalAppearance {
  try {
    const saved = localStorage.getItem(portalAppearanceKey);
    return saved === "classic" || saved === "glass" ? saved : (memoryPreference ?? "glass");
  } catch {
    return memoryPreference ?? "glass";
  }
}

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changeEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changeEvent, listener);
  };
}

// One preference seam for a future settings control; no settings UI yet.
export function setPortalAppearance(appearance: PortalAppearance) {
  memoryPreference = appearance;
  try {
    localStorage.setItem(portalAppearanceKey, appearance);
  } catch {
    /* Session-only when storage is unavailable. */
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function usePortalAppearance() {
  return useSyncExternalStore(subscribe, snapshot, () => "glass" as const);
}

// Resolve the browser preference before loading an optional effect module.
// The server still lays out the default glass chrome without mounting Glisse.
export function usePortalMaterialEnabled() {
  return useSyncExternalStore(subscribe, snapshot, () => "classic" as const) === "glass";
}

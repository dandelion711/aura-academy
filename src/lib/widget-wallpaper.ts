/** A wallpaper-only material: the browser filters a static image, never the live scene. */
export type WidgetWallpaper = {
  background: string;
  inset: string;
  filter: string;
  tint: string;
  dark: boolean;
};

export function captureWidgetWallpaper(
  shell: HTMLElement,
  card?: HTMLElement,
): WidgetWallpaper | null {
  const material = card?.querySelector<HTMLElement>(".overview-widget-material");
  if ((card && !material) || !shell.matches(".student-glass-workspace")) return null;
  const wallpaper = getComputedStyle(shell, "::before");
  const surface = getComputedStyle(material ?? shell);
  if (
    wallpaper.display === "none" ||
    surface.display === "none" ||
    window.matchMedia(
      "(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)",
    ).matches
  )
    return null;
  const shellStyle = getComputedStyle(shell);
  const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  return {
    background: wallpaper.background,
    inset: `${wallpaper.top} ${wallpaper.right} ${wallpaper.bottom} ${wallpaper.left}`,
    // Overview widget cards use a lightweight frosted blur, while
    // expanded full-screen workflows keep the calm frosted reading backdrop.
    filter: `blur(${shellStyle.getPropertyValue("--portal-workflow-blur").trim() || "24px"}) saturate(1.5)`,
    tint:
      shellStyle.getPropertyValue("--portal-workflow-tint").trim() ||
      (dark ? "rgba(10, 20, 34, 0.88)" : "rgba(246, 251, 255, 0.84)"),
    dark,
  };
}

export function updateWidgetWallpaper(plane: HTMLElement, shell: HTMLElement) {
  const wallpaper = getComputedStyle(shell, "::before");
  Object.assign((plane.firstElementChild as HTMLElement).style, {
    background: wallpaper.background,
    inset: `${wallpaper.top} ${wallpaper.right} ${wallpaper.bottom} ${wallpaper.left}`,
  });
  const tintLayer = plane.lastElementChild as HTMLElement | null;
  if (tintLayer && tintLayer !== plane.firstElementChild) {
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const tint =
      getComputedStyle(shell).getPropertyValue("--portal-workflow-tint").trim() ||
      (dark ? "rgba(10, 20, 34, 0.88)" : "rgba(246, 251, 255, 0.84)");
    tintLayer.style.background = tint;
  }
}

export function createWidgetWallpaper(material: WidgetWallpaper, shell: HTMLElement) {
  const plane = document.createElement("div");
  plane.className = "portal-widget-wallpaper";
  plane.setAttribute("aria-hidden", "true");
  const image = document.createElement("div");
  Object.assign(image.style, {
    position: "absolute",
    inset: material.inset,
    background: material.background,
    filter: material.filter,
  });
  const tint = document.createElement("div");
  Object.assign(tint.style, {
    position: "absolute",
    inset: "0",
    background: material.tint,
  });
  plane.append(image, tint);
  updateWidgetWallpaper(plane, shell);
  return plane;
}

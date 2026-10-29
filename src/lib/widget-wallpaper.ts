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
  return {
    background: wallpaper.background,
    inset: `${wallpaper.top} ${wallpaper.right} ${wallpaper.bottom} ${wallpaper.left}`,
    // Glisse's SVG lens is sized to the card and bends its rim. Its face
    // uses 1.5 saturation; keep that color treatment without a card-sized URL
    // filter that clips the full wallpaper or disappears when the card unmounts.
    filter: material
      ? (surface.backdropFilter || surface.getPropertyValue("-webkit-backdrop-filter")).replace(
          /url\([^)]*\)/g,
          "saturate(1.5)",
        )
      : `blur(${surface.getPropertyValue("--portal-workflow-blur").trim()}) saturate(1.5)`,
    // Up next is a dark launcher, but its Attendance destination is light.
    tint: card?.classList.contains("portal-next-lesson")
      ? getComputedStyle(shell).getPropertyValue("--portal-workflow-tint").trim() ||
        "rgba(246, 251, 255, 0.84)"
      : material
        ? surface.backgroundColor
        : surface.getPropertyValue("--portal-workflow-tint").trim(),
    dark: false,
  };
}

export function updateWidgetWallpaper(plane: HTMLElement, shell: HTMLElement) {
  const wallpaper = getComputedStyle(shell, "::before");
  Object.assign((plane.firstElementChild as HTMLElement).style, {
    background: wallpaper.background,
    inset: `${wallpaper.top} ${wallpaper.right} ${wallpaper.bottom} ${wallpaper.left}`,
  });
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
  Object.assign(tint.style, { position: "absolute", inset: "0", background: material.tint });
  plane.append(image, tint);
  updateWidgetWallpaper(plane, shell);
  return plane;
}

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
  card: HTMLElement,
): WidgetWallpaper | null {
  const material = card.querySelector<HTMLElement>(".overview-widget-material");
  if (!material || !shell.matches(".student-glass-workspace")) return null;
  const wallpaper = getComputedStyle(shell, "::before");
  const surface = getComputedStyle(material);
  if (wallpaper.display === "none" || surface.display === "none") return null;
  return {
    background: wallpaper.background,
    inset: `${wallpaper.top} ${wallpaper.right} ${wallpaper.bottom} ${wallpaper.left}`,
    // Glisse's SVG lens is sized to the card and bends its rim. Its face
    // uses 1.5 saturation; keep that color treatment without a card-sized URL
    // filter that clips the full wallpaper or disappears when the card unmounts.
    filter: (surface.backdropFilter || surface.getPropertyValue("-webkit-backdrop-filter")).replace(
      /url\([^)]*\)/g,
      "saturate(1.5)",
    ),
    tint: surface.backgroundColor,
    dark: card.classList.contains("portal-next-lesson"),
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

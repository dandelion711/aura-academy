import { isAppleMobile } from "./pwa.ts";

export type InstallGuide =
  | "ios"
  | "ios-browser"
  | "mac-safari"
  | "android"
  | "desktop"
  | "unsupported"
  | "in-app";

/** Browser hints only select instructions; beforeinstallprompt remains the install authority. */
export function installGuide(
  userAgent: string,
  platform: string,
  touchPoints: number,
): InstallGuide {
  if (/FBAN|FBAV|Instagram|Line\/|MicroMessenger|; wv\)/i.test(userAgent)) return "in-app";
  const safari =
    /Safari\//.test(userAgent) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|OPiOS/.test(userAgent);
  if (isAppleMobile(userAgent, platform, touchPoints)) return safari ? "ios" : "ios-browser";
  if (/Android/i.test(userAgent)) return "android";
  if (/Macintosh|MacIntel/.test(userAgent + platform) && safari) return "mac-safari";
  if (/Chrome|Chromium|Edg\//.test(userAgent)) return "desktop";
  return "unsupported";
}

import InAppSpy from "inapp-spy";
import { isAppleMobile } from "./pwa.ts";
import { installGuide } from "./pwa-install.ts";

export type InAppBrowserContext = {
  isInApp: boolean;
  platform: "ios" | "android" | "other";
  iosMajor?: number;
  appName?: string;
  appKey?: string;
  guidance: "safari-toolbar" | "app-menu";
};
export function isBrowserHandoff(hash: string): boolean {
  return new URLSearchParams(hash.replace(/^#/, "")).get("handoff") === "1";
}
export function browserHandoffUrl(url: string): string {
  const target = new URL(url);
  if (!/^https?:$/.test(target.protocol) || target.username || target.password)
    throw new Error("Invalid sign-in URL");
  const fragment = new URLSearchParams(target.hash.slice(1));
  // This is an untrusted UI hint, never evidence of browser identity or
  // authorization to redeem. Keep it with the token, out of HTTP request logs.
  fragment.set("handoff", "1");
  target.pathname = "/sign-in/browser";
  target.hash = fragment.toString();
  return target.toString();
}
export function launchExternalBrowser(url: string): void {
  window.location.assign(url);
}
export function detectInAppBrowser(input: {
  userAgent: string;
  platform?: string;
  touchPoints?: number;
  standalone?: boolean;
}): InAppBrowserContext {
  const { userAgent, platform = "", touchPoints = 0, standalone = false } = input;
  const apple = isAppleMobile(userAgent, platform, touchPoints);
  const detected = userAgent
    ? InAppSpy({ ua: userAgent })
    : { isInApp: false, appKey: undefined, appName: undefined };
  const appKey =
    detected.appKey ??
    (/\bTelegram/i.test(userAgent)
      ? "telegram"
      : /\bWhatsApp/i.test(userAgent)
        ? "whatsapp"
        : /\bTikTok/i.test(userAgent)
          ? "tiktok"
          : undefined);
  // inapp-spy's broad iPhone/no-Safari rule also matches some ordinary iOS
  // browsers. Explicit app tokens still take precedence over browser tokens.
  const knownBrowser =
    !appKey && /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|Ddg|DuckDuckGo|Brave/i.test(userAgent);
  const embedded =
    Boolean(appKey) ||
    (detected.isInApp && !knownBrowser) ||
    installGuide(userAgent, platform, touchPoints) === "in-app";
  const os = /(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)/i.exec(userAgent);
  const ipadVersion = apple && !os ? /Version\/(\d+)/i.exec(userAgent) : null;
  return {
    isInApp: !standalone && embedded,
    platform: apple ? "ios" : /Android/i.test(userAgent) ? "android" : "other",
    iosMajor: os ? Number(os[1]) : ipadVersion ? Number(ipadVersion[1]) : undefined,
    appKey,
    appName:
      detected.appName ??
      (appKey === "telegram"
        ? "Telegram"
        : appKey === "whatsapp"
          ? "WhatsApp"
          : appKey === "tiktok"
            ? "TikTok"
            : undefined),
    guidance: apple && !appKey ? "safari-toolbar" : "app-menu",
  };
}
/** UI hints only: app versions can expose different toolbar/menu labels. */
export function browserOpeningInstructions(context: InAppBrowserContext): readonly string[] {
  if (context.appKey === "telegram")
    return [
      "Tap the menu (⋯ or ⋮) in Telegram's browser.",
      context.platform === "ios"
        ? "Choose Open in Browser or Open in Safari."
        : "Choose Open in Browser.",
    ];
  if (context.appKey === "instagram")
    return ["Tap the menu (⋯ or ⋮) in Instagram's browser.", "Choose Open in external browser."];
  if (context.appKey === "whatsapp")
    return context.platform === "ios"
      ? [
          "Look for the Safari icon in WhatsApp's browser toolbar. If it's missing, open the browser's menu or Share options.",
          "Choose Safari or Open in browser.",
        ]
      : ["Tap the menu (⋯ or ⋮) in WhatsApp's browser.", "Choose Open in browser."];
  if (context.guidance === "safari-toolbar")
    return ["Tap the Safari icon in the app's browser toolbar."];
  return ["Tap the app's menu (⋯ or ⋮).", "Choose Open in browser."];
}
export function externalBrowserUrl(url: string, context: InAppBrowserContext): string | null {
  const target = new URL(url);
  if (!/^https?:$/.test(target.protocol) || target.username || target.password)
    throw new Error("Invalid sign-in URL");
  if (context.platform === "ios") {
    // Undocumented Safari scheme: best effort on iOS 17+, always paired with
    // visible toolbar guidance. Do not route login credentials via third parties.
    return target.protocol === "https:" && (context.iosMajor ?? 0) >= 17
      ? target.toString().replace(/^https:/, "x-safari-https:")
      : null;
  }
  if (context.platform === "android") {
    return `intent://${target.host}${target.pathname}${target.search}${target.hash}#Intent;scheme=${target.protocol.slice(0, -1)};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(target.toString())};end`;
  }
  return null;
}

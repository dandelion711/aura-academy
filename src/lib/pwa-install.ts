import { isAppleMobile, type InstallPromptEvent } from "./pwa.ts";

export type InstallGuide =
  | "ios"
  | "ios-browser"
  | "ios-other"
  | "mac-safari"
  | "android"
  | "android-samsung"
  | "android-firefox"
  | "android-yandex"
  | "android-yandex-app"
  | "android-mi"
  | "android-huawei"
  | "desktop"
  | "desktop-edge"
  | "desktop-yandex"
  | "windows-firefox"
  | "unsupported"
  | "in-app";

/** Browser hints select instructions; install APIs remain the install authority. */
export function installGuide(
  userAgent: string,
  platform: string,
  touchPoints: number,
): InstallGuide {
  const appleMobile = isAppleMobile(userAgent, platform, touchPoints);
  // Known embedded browsers, Android WebViews, and iOS WebViews without Safari's token.
  if (
    /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Twitter|TikTok|Bytedance|musical_ly|Snapchat|LinkedInApp|Telegram|GSA\/|;\s*wv\b/i.test(
      userAgent,
    ) ||
    (appleMobile &&
      /AppleWebKit/i.test(userAgent) &&
      !/Safari\//i.test(userAgent) &&
      !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|Ddg|DuckDuckGo|Brave/i.test(userAgent))
  )
    return "in-app";

  const otherAppleBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|Ddg|DuckDuckGo|Brave/i.test(
    userAgent,
  );
  const safari =
    /Safari\//i.test(userAgent) &&
    !/Chrome|Chromium|Edg|OPR/i.test(userAgent) &&
    !otherAppleBrowser;
  if (appleMobile) {
    const os = /(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)(?:_(\d+))?/i.exec(userAgent);
    const oldOS = os && (Number(os[1]) < 16 || (Number(os[1]) === 16 && Number(os[2] ?? 0) < 4));
    if (safari) return "ios";
    if (otherAppleBrowser && !oldOS) return "ios-browser";
    return "ios-other";
  }
  if (/Android/i.test(userAgent)) {
    if (/SamsungBrowser\//i.test(userAgent)) return "android-samsung";
    if (/Firefox\//i.test(userAgent)) return "android-firefox";
    if (/YaApp_Android\/|YaSearchApp\/|YaSearchBrowser\//i.test(userAgent))
      return "android-yandex-app";
    if (/YaBrowser\//i.test(userAgent)) return "android-yandex";
    if (/MiuiBrowser\/|MiBrowser\//i.test(userAgent)) return "android-mi";
    if (/HuaweiBrowser\//i.test(userAgent)) return "android-huawei";
    return "android";
  }
  if (/Macintosh|MacIntel/i.test(userAgent + platform) && safari) return "mac-safari";
  const firefox = /Firefox\/(\d+)/i.exec(userAgent);
  if (/Windows|Win32|Win64/i.test(userAgent + platform) && firefox && Number(firefox[1]) >= 143)
    return "windows-firefox";
  if (/Edg\//i.test(userAgent)) return "desktop-edge";
  if (/YaBrowser\//i.test(userAgent)) return "desktop-yandex";
  if (/Chrome|Chromium|OPR\/|YaBrowser/i.test(userAgent)) return "desktop";
  return "unsupported";
}

/** Huawei may package this site in an isolated Quick App. Prefer its browser bookmark. */
export function canOfferInstallation(guide: InstallGuide, nativeAvailable: boolean): boolean {
  if (guide === "android-huawei") return false;
  return nativeAvailable || (guide !== "unsupported" && guide !== "in-app");
}

export type InstallResult = "accepted" | "dismissed" | "unavailable";
export type InstallNavigator = { install?: () => Promise<unknown> };

/** One prompt owner, with synchronous API invocation to preserve the click's activation. */
export function createInstallController(browser: InstallNavigator, changed: () => void) {
  let prompt: InstallPromptEvent | undefined;
  const capturedEvents = new WeakSet<Event>();
  let webInstallFailed = false;
  let installed = false;
  let pending: Promise<InstallResult> | undefined;
  const available = () =>
    !installed && (Boolean(prompt) || (!webInstallFailed && typeof browser.install === "function"));
  const request = async (): Promise<InstallResult> => {
    if (!available()) return "unavailable";
    if (!webInstallFailed && typeof browser.install === "function") {
      try {
        // Aura's linked manifest declares a stable id; install only this document's app.
        await browser.install();
        installed = true;
        prompt = undefined;
        changed();
        return "accepted";
      } catch (error) {
        if (error && typeof error === "object" && "name" in error && error.name === "AbortError")
          return "dismissed";
        webInstallFailed = true;
        changed();
        // A failed API call may consume activation. Keep the legacy prompt for the next click.
        throw error;
      }
    }
    const captured = prompt;
    prompt = undefined;
    changed();
    if (!captured) return "unavailable";
    await captured.prompt();
    const choice = await captured.userChoice;
    return choice.outcome;
  };
  return {
    available,
    isInstalled: () => installed,
    capture(event: Event) {
      const candidate = event as InstallPromptEvent;
      if (
        installed ||
        capturedEvents.has(event) ||
        typeof candidate.prompt !== "function" ||
        !candidate.userChoice
      )
        return;
      event.preventDefault();
      capturedEvents.add(event);
      prompt = candidate;
      changed();
    },
    setInstalled(value: boolean) {
      installed = value;
      if (installed) prompt = undefined;
      changed();
    },
    install(): Promise<InstallResult> {
      if (pending) return pending;
      pending = request().finally(() => {
        pending = undefined;
      });
      return pending;
    },
  };
}

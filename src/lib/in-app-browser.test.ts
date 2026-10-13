import assert from "node:assert/strict";
import { test } from "node:test";
import {
  browserHandoffUrl,
  browserOpeningInstructions,
  detectInAppBrowser,
  externalBrowserUrl,
  isBrowserHandoff,
} from "./in-app-browser.ts";
const link = `https://school.example/sign-in#token=${"a".repeat(43)}`;
const iphone = (version: number, extra = "") =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS ${version}_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 ${extra}`;
test("browser destination keeps the token and attempt marker in the fragment across native fallback", () => {
  const handoff = browserHandoffUrl(link);
  const url = new URL(handoff);
  assert.equal(url.pathname, "/sign-in/browser");
  assert.equal(url.search, "");
  assert.equal(new URLSearchParams(url.hash.slice(1)).get("token"), "a".repeat(43));
  assert.equal(isBrowserHandoff(url.hash), true);
  assert.equal(browserHandoffUrl(handoff), handoff);
  const android = detectInAppBrowser({
    userAgent: "Mozilla/5.0 (Android 15; wv) Chrome/140.0 Mobile Safari/537.36",
  });
  const intent = externalBrowserUrl(handoff, android)!;
  assert.ok(intent.includes(`S.browser_fallback_url=${encodeURIComponent(handoff)}`));
  assert.ok(intent.includes("#token=" + "a".repeat(43) + "&handoff=1#Intent;"));
  const ios = detectInAppBrowser({ userAgent: iphone(18, "Instagram") });
  assert.equal(externalBrowserUrl(handoff, ios), handoff.replace("https:", "x-safari-https:"));
});
test("attempt markers never bypass app detection and invalid schemes cannot be transferred", () => {
  for (const hash of ["", "#handoff=0", "#handoff=true", "#token=handoff=1"])
    assert.equal(isBrowserHandoff(hash), false);
  assert.equal(detectInAppBrowser({ userAgent: iphone(18, "Instagram") }).isInApp, true);
  for (const url of ["javascript:alert(1)", "https://user:password@school.example/sign-in"])
    assert.throws(() => browserHandoffUrl(url));
});
test("older iOS and unknown versions receive manual Safari toolbar guidance", () => {
  for (const ua of [iphone(15), iphone(16), "iPhone AppleWebKit Mobile"]) {
    const context = detectInAppBrowser({ userAgent: ua });
    assert.equal(context.isInApp, true);
    assert.equal(context.guidance, "safari-toolbar");
    assert.equal(externalBrowserUrl(link, context), null);
  }
});
test("iOS 17, 18 and 26 offer a best-effort Safari scheme preserving the unused token", () => {
  for (const version of [17, 18, 26]) {
    const context = detectInAppBrowser({ userAgent: iphone(version, "Instagram 350.0") });
    assert.equal(context.appKey, "instagram");
    assert.equal(context.guidance, "app-menu");
    assert.equal(externalBrowserUrl(link, context), link.replace("https:", "x-safari-https:"));
  }
});
test("named social and messaging apps are detected before browser tokens", () => {
  for (const extra of [
    "Instagram",
    "FBAV/400.0",
    "MicroMessenger/8.0",
    "Line/15.0",
    "musical_ly",
    "Snapchat/14.0",
    "LinkedInApp",
    "Reddit/2026.1",
    "WAiOS/2.0",
    "Barcelona/300.0",
  ]) {
    assert.equal(
      detectInAppBrowser({ userAgent: iphone(18, `Safari/604.1 ${extra}`) }).isInApp,
      true,
      extra,
    );
  }
});
test("standalone Safari, Chrome, Firefox and Edge do not show an exit gate", () => {
  for (const extra of [
    "Version/18.0 Safari/604.1",
    "CriOS/140.0",
    "FxiOS/140.0",
    "EdgiOS/140.0",
    "Brave/1.0",
  ]) {
    assert.equal(detectInAppBrowser({ userAgent: iphone(18, extra) }).isInApp, false, extra);
  }
  assert.equal(
    detectInAppBrowser({ userAgent: "Mozilla/5.0 (Android 15) Chrome/140.0 Safari/537.36" })
      .isInApp,
    false,
  );
  assert.equal(
    detectInAppBrowser({
      userAgent: "Mozilla/5.0 Macintosh Version/18.0 Safari/605.1",
      platform: "MacIntel",
    }).isInApp,
    false,
  );
});

test("Yandex Browser and Yandex app tabs can sign in without an unnecessary browser transfer", () => {
  for (const marker of [
    "YaBrowser/26.9",
    "YaApp_Android/26.9 YaSearchBrowser/26.9",
    "YaSearchApp/26.9",
  ]) {
    const ua = `Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36 ${marker}`;
    assert.equal(detectInAppBrowser({ userAgent: ua }).isInApp, false, marker);
    assert.equal(detectInAppBrowser({ userAgent: `${ua} Telegram` }).isInApp, true, marker);
  }
});
test("iPad desktop user agents and installed apps are handled without blocking sign-in", () => {
  const context = detectInAppBrowser({
    userAgent: "Mozilla/5.0 Macintosh AppleWebKit/605.1 Version/18.0 Mobile",
    platform: "MacIntel",
    touchPoints: 5,
  });
  assert.equal(context.platform, "ios");
  assert.equal(context.iosMajor, 18);
  assert.equal(context.isInApp, true);
  assert.equal(detectInAppBrowser({ userAgent: iphone(18), standalone: true }).isInApp, false);
});
test("Android WebViews use a browser intent with token and fallback preserved", () => {
  const context = detectInAppBrowser({
    userAgent:
      "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36",
  });
  assert.equal(context.isInApp, true);
  assert.equal(context.platform, "android");
  const url = externalBrowserUrl(link, context)!;
  assert.ok(url.startsWith("intent://school.example/sign-in#token="));
  assert.ok(url.includes(`S.browser_fallback_url=${encodeURIComponent(link)}`));
  assert.ok(!url.includes("package="), "The Android request does not hardcode Chrome");
});
test("Telegram's client bridge is detected even with a Safari user agent", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { TelegramWebviewProxy: {} },
  });
  try {
    const context = detectInAppBrowser({ userAgent: iphone(18, "Version/18.0 Safari/604.1") });
    assert.equal(context.isInApp, true);
    assert.equal(context.appKey, "telegram");
    assert.equal(context.guidance, "app-menu");
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
test("unsupported and unsafe escape URLs stay manual or are rejected", () => {
  assert.equal(
    externalBrowserUrl(
      "http://school.example/sign-in",
      detectInAppBrowser({ userAgent: iphone(18) }),
    ),
    null,
  );
  assert.equal(externalBrowserUrl(link, detectInAppBrowser({ userAgent: "unknown" })), null);
  for (const url of ["javascript:alert(1)", "https://user:password@school.example/sign-in"]) {
    assert.throws(() => externalBrowserUrl(url, detectInAppBrowser({ userAgent: iphone(18) })));
  }
});
test("named apps select browser opening steps while unknown apps keep platform guidance", () => {
  for (const fixture of [
    { ua: iphone(18, "Instagram"), key: "instagram", step: "Choose Open in external browser." },
    {
      ua: iphone(18, "Telegram Safari/604.1"),
      key: "telegram",
      step: "Choose Open in Browser or Open in Safari.",
    },
    {
      ua: "Mozilla/5.0 (Android 15; wv) Telegram Chrome/140 Safari/537.36",
      key: "telegram",
      step: "Choose Open in Browser.",
    },
    {
      ua: iphone(18, "WAiOS/2.0 Safari/604.1"),
      key: "whatsapp",
      step: "Choose Safari or Open in browser.",
    },
    {
      ua: "Mozilla/5.0 (Android 15) WA4A/2.0 Chrome/140 Safari/537.36",
      key: "whatsapp",
      step: "Choose Open in browser.",
    },
    {
      ua: iphone(18, "WhatsApp Safari/604.1"),
      key: "whatsapp",
      step: "Choose Safari or Open in browser.",
    },
  ]) {
    const context = detectInAppBrowser({ userAgent: fixture.ua });
    assert.equal(context.isInApp, true);
    assert.equal(context.appKey, fixture.key);
    assert.ok(browserOpeningInstructions(context).includes(fixture.step));
    assert.equal(detectInAppBrowser({ userAgent: fixture.ua, standalone: true }).isInApp, false);
  }
  assert.deepEqual(browserOpeningInstructions(detectInAppBrowser({ userAgent: iphone(16) })), [
    "Tap the Safari icon in the app's browser toolbar.",
  ]);
  assert.deepEqual(
    browserOpeningInstructions(detectInAppBrowser({ userAgent: "Android; wv) Chrome/140" })),
    ["Tap the app's menu (⋯ or ⋮).", "Choose Open in browser."],
  );
});

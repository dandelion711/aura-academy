import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canOfferInstallation,
  createInstallController,
  installGuide,
  type InstallNavigator,
} from "./pwa-install.ts";
import type { InstallPromptEvent } from "./pwa.ts";

const cases = [
  ["iPhone Version/18.0 Mobile Safari/604.1", "iPhone", 5, "ios"],
  ["Macintosh Version/18.0 Safari/605.1", "MacIntel", 5, "ios"],
  ["Macintosh Version/18.0 Safari/605.1", "", 5, "ios"],
  ["iPhone OS 16_3 CriOS/130 Mobile Safari/604.1", "iPhone", 5, "ios-other"],
  ["iPhone OS 16_4 CriOS/130 Mobile Safari/604.1", "iPhone", 5, "ios-browser"],
  ...[
    "CriOS/130",
    "FxiOS/130",
    "EdgiOS/130",
    "OPiOS/130",
    "OPT/3",
    "YaBrowser/24",
    "Ddg/7",
    "Brave/1",
  ].map((browser) => [`iPhone ${browser} Mobile Safari/604.1`, "iPhone", 5, "ios-browser"]),
  ["Macintosh Version/18.0 Safari/605.1", "MacIntel", 0, "mac-safari"],
  ["Macintosh Chrome/130 Safari/537.36", "MacIntel", 0, "desktop"],
  ["Android Firefox/130", "Linux", 5, "android-firefox"],
  ["Android Chrome/130 SamsungBrowser/26 Safari/537.36", "Linux", 5, "android-samsung"],
  ["Android Chrome/130 EdgA/130 Safari/537.36", "Linux", 5, "android"],
  ["Android Chrome/140 YaBrowser/26.9 Mobile Safari/537.36", "Linux", 5, "android-yandex"],
  ["Android Chrome/140 YaApp_Android/26.9 YaSearchBrowser/26.9", "Linux", 5, "android-yandex-app"],
  ["Android Chrome/140 YaSearchApp/26.9 YaBrowser/26.9", "Linux", 5, "android-yandex-app"],
  ["Android Chrome/140 MiuiBrowser/18.0", "Linux", 5, "android-mi"],
  ["Android Chrome/140 HuaweiBrowser/16.0", "Linux", 5, "android-huawei"],
  ...["OPR/90", "UCBrowser/15", "VivoBrowser/26", "HeyTapBrowser/40", "Phoenix/18"].map(
    (token) => [`Android Chrome/140 ${token} Mobile Safari/537.36`, "Linux", 5, "android"] as const,
  ),
  ["Windows Firefox/130", "Win32", 0, "unsupported"],
  ["Windows Firefox/143", "Win32", 0, "windows-firefox"],
  ["Macintosh Firefox/150", "MacIntel", 0, "unsupported"],
  ["Linux Firefox/150", "Linux", 0, "unsupported"],
  ["Windows Chrome/130 Edg/130", "Win32", 0, "desktop-edge"],
  ["Windows Chrome/130 OPR/100", "Win32", 0, "desktop"],
  ["Windows Chrome/140 YaBrowser/26.9", "Win32", 0, "desktop-yandex"],
  ["Linux Chromium/130", "Linux", 0, "desktop"],
  ["", "", 0, "unsupported"],
] as const;
for (const [ua, platform, touch, guide] of cases) {
  test(`install guidance: ${ua || "unknown browser"}`, () => {
    assert.equal(installGuide(ua as string, platform as string, touch as number), guide);
  });
}

test("embedded browsers take precedence over their underlying browser", () => {
  for (const marker of [
    "FBAN/FBIOS",
    "FB_IAB",
    "Instagram",
    "Line/14",
    "MicroMessenger",
    "Twitter",
    "TikTok",
    "Snapchat",
    "LinkedInApp",
    "Telegram",
    "GSA/350",
  ]) {
    assert.equal(
      installGuide(`iPhone AppleWebKit/605 Mobile Safari/604.1 ${marker}`, "iPhone", 5),
      "in-app",
      marker,
    );
  }
  assert.equal(installGuide("Android; wv) Chrome/130", "Linux", 5), "in-app");
  assert.equal(installGuide("iPhone AppleWebKit/605 Mobile/15E148", "iPhone", 5), "in-app");
});

test("Huawei Quick Apps are not automatically offered as a login-preserving installation", () => {
  for (const native of [true, false]) {
    assert.equal(canOfferInstallation("android-huawei", native), false);
    assert.equal(canOfferInstallation("android-yandex", native), true);
    assert.equal(canOfferInstallation("android-yandex-app", native), true);
    assert.equal(canOfferInstallation("android-mi", native), true);
  }
  assert.equal(canOfferInstallation("unsupported", false), false);
  assert.equal(canOfferInstallation("unsupported", true), true);
});

test("manufacturer name does not override the actual browser or a WebView", () => {
  for (const device of [
    "Xiaomi",
    "Redmi",
    "POCO",
    "Samsung",
    "HONOR",
    "HUAWEI",
    "TECNO",
    "Infinix",
    "vivo",
    "OPPO",
    "realme",
  ]) {
    const base = `Mozilla/5.0 (Linux; Android 15; ${device}) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36`;
    assert.equal(installGuide(base, "Linux", 5), "android", device);
    assert.equal(installGuide(`${base} YaBrowser/26.9`, "Linux", 5), "android-yandex", device);
    assert.equal(installGuide(`${base} Telegram`, "Linux", 5), "in-app", device);
  }
  assert.equal(installGuide("Android; wv) Chrome/140 HuaweiBrowser/16", "Linux", 5), "in-app");
});

function prompt(
  run: () => Promise<void> = async () => {},
  outcome: "accepted" | "dismissed" = "accepted",
) {
  return Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt: run,
    userChoice: Promise.resolve({ outcome }),
  }) as InstallPromptEvent;
}

test("legacy prompts are consumed once and concurrent clicks share one request", async () => {
  const controller = createInstallController({}, () => {});
  let finish!: () => void;
  let calls = 0;
  const event = prompt(() => {
    calls++;
    return new Promise<void>((resolve) => {
      finish = resolve;
    });
  });
  controller.capture(event);
  assert.equal(event.defaultPrevented, true);
  assert.equal(calls, 0, "capturing never installs automatically");
  const first = controller.install();
  assert.equal(controller.install(), first);
  assert.equal(calls, 1);
  finish();
  assert.equal(await first, "accepted");
  assert.equal(controller.isInstalled(), false, "legacy acceptance waits for appinstalled");
  assert.equal(await controller.install(), "unavailable");
  controller.capture(event);
  assert.equal(controller.available(), false, "redispatching cannot reuse a consumed prompt");
  controller.capture(prompt(async () => {}, "dismissed"));
  assert.equal(await controller.install(), "dismissed");
});

test("failed legacy prompts are consumed and fresh prompts remain usable", async () => {
  const controller = createInstallController({}, () => {});
  controller.capture(
    prompt(async () => {
      throw new Error("failed");
    }),
  );
  await assert.rejects(controller.install(), /failed/);
  assert.equal(controller.available(), false);
  controller.capture(prompt());
  assert.equal(await controller.install(), "accepted");
});

test("Web Install works without beforeinstallprompt, preserving its navigator receiver", async () => {
  let calls = 0;
  const browser: InstallNavigator = {
    install: async function () {
      assert.equal(this, browser);
      calls++;
      return {};
    },
  };
  const controller = createInstallController(browser, () => {});
  assert.equal(controller.available(), true);
  assert.equal(calls, 0);
  assert.equal(await controller.install(), "accepted");
  assert.equal(calls, 1);
  assert.equal(controller.isInstalled(), true);
  assert.equal(controller.available(), false);
});

test("Web Install failures preserve legacy fallback for a new user gesture", async () => {
  let webCalls = 0;
  let legacyCalls = 0;
  const controller = createInstallController(
    {
      install: async () => {
        webCalls++;
        throw new Error("API failed");
      },
    },
    () => {},
  );
  controller.capture(
    prompt(async () => {
      legacyCalls++;
    }),
  );
  await assert.rejects(controller.install(), /API failed/);
  assert.equal(legacyCalls, 0, "do not reuse consumed activation");
  assert.equal(controller.available(), true);
  assert.equal(await controller.install(), "accepted");
  assert.equal(webCalls, 1);
  assert.equal(legacyCalls, 1);
  assert.equal(controller.isInstalled(), false);
});

test("Web Install cancellation is a dismissal and remains retryable", async () => {
  let calls = 0;
  const controller = createInstallController(
    {
      install: async () => {
        calls++;
        throw new DOMException("Cancelled", "AbortError");
      },
    },
    () => {},
  );
  assert.equal(await controller.install(), "dismissed");
  assert.equal(controller.available(), true);
  assert.equal(await controller.install(), "dismissed");
  assert.equal(calls, 2);
});

test("installation removes stale prompts and invalid events are ignored", async () => {
  const controller = createInstallController({}, () => {});
  controller.capture(new Event("beforeinstallprompt"));
  assert.equal(controller.available(), false);
  controller.capture(prompt());
  controller.setInstalled(true);
  controller.capture(prompt());
  assert.equal(await controller.install(), "unavailable");
  controller.setInstalled(false);
  assert.equal(await controller.install(), "unavailable");
});

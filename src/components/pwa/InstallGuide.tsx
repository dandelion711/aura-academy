import { useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  PlusSquare,
  Share,
  Smartphone,
} from "lucide-react";
import { usePwa } from "@/context/PwaProvider";
import { useLocale } from "@/i18n/LocaleProvider";
import { usePortalCatalog } from "@/i18n/use-portal-catalog";
import { translatePortal } from "@/i18n/portal-messages";
import { installGuide, type InstallGuide as Guide } from "@/lib/pwa-install";
import { Button } from "@/components/ui/button";

const instructions = {
  "desktop-yandex": [
    [
      PlusSquare,
      "Open Yandex Browser’s side panel",
      "Choose Add site as app from the side panel’s menu.",
    ],
    [
      Smartphone,
      "Open Aura from Yandex Browser’s side panel",
      "Use the same browser profile where you signed in.",
    ],
  ],
  "android-yandex": [
    [Ellipsis, "Open Yandex Browser’s menu", "Use the menu beside the address bar."],
    [
      PlusSquare,
      "Choose Add shortcut to desktop",
      "Confirm Add to place Aura on your Home Screen.",
    ],
    [
      Smartphone,
      "Open Aura from your Home Screen",
      "The shortcut opens in Yandex Browser, even if another browser is your default. Use the browser where you signed in.",
    ],
  ],
  "android-yandex-app": [
    [Ellipsis, "Open the Yandex app’s menu", "Use the menu on the current tab."],
    [PlusSquare, "Choose Add shortcut", "Confirm Add to place Aura on your Home Screen."],
    [
      Smartphone,
      "Open Aura from your Home Screen",
      "The shortcut opens in the Yandex app where you signed in.",
    ],
  ],
  "android-mi": [
    [Ellipsis, "Open Mi Browser’s menu", "Look for the menu in the bottom toolbar."],
    [
      PlusSquare,
      "Choose Add to Home screen",
      "Your browser may offer this under Bookmarks. Confirm Add if available; otherwise keep a bookmark in this browser.",
    ],
    [
      Smartphone,
      "Open Aura in the same browser",
      "Use the browser where you signed in to keep your saved login.",
    ],
  ],
  "android-huawei": [
    [Ellipsis, "Open Huawei Browser’s menu", "Use the menu in the bottom toolbar."],
    [
      PlusSquare,
      "Save Aura as a browser bookmark",
      "Choose Add bookmark and keep it in Huawei Browser. A Home Screen Quick App may require a separate sign-in.",
    ],
    [
      Smartphone,
      "Open Aura from your browser bookmarks",
      "Use the browser where you signed in to keep your saved login.",
    ],
  ],
  ios: [
    [
      Share,
      "Tap Share in Safari",
      "Look for the square with an upward arrow. You may need to open the More menu first.",
    ],
    [PlusSquare, "Choose Add to Home Screen", "Scroll down the share menu if you don’t see it."],
    [
      Smartphone,
      "Tap Add, then open Aura",
      "Keep Open as Web App enabled if shown. Find the Aura icon on your Home Screen.",
    ],
  ],
  "ios-other": [
    [
      ExternalLink,
      "Open this page in Safari",
      "Copy this page’s address and paste it into Safari.",
    ],
    [
      Share,
      "Tap Share, then Add to Home Screen",
      "Scroll down the share menu if you don’t see it.",
    ],
    [
      Smartphone,
      "Tap Add, then open Aura",
      "Keep Open as Web App enabled if shown. Find the Aura icon on your Home Screen.",
    ],
  ],
  "ios-browser": [
    [
      Share,
      "Open your browser’s Share menu",
      "Look beside the address bar or in the browser’s menu for Share.",
    ],
    [
      PlusSquare,
      "Choose Add to Home Screen",
      "Available in supported browsers on iOS and iPadOS 16.4 or later. If this option is missing, open the page in Safari.",
    ],
    [
      Smartphone,
      "Tap Add, then open Aura",
      "Keep Open as Web App enabled if shown. Find the Aura icon on your Home Screen.",
    ],
  ],
  "android-samsung": [
    [
      PlusSquare,
      "Tap the install icon in Samsung Internet",
      "Look beside the address bar, or open the browser’s three-line or three-dot menu.",
    ],
    [
      PlusSquare,
      "Choose Add page to, then Home screen",
      "If Install is offered instead, choose it and confirm.",
    ],
    [
      Smartphone,
      "Open Aura from your Home Screen",
      "Look for the Aura icon alongside your other apps.",
    ],
  ],
  "android-firefox": [
    [Ellipsis, "Open your browser’s menu", "Tap the three dots beside the address bar."],
    [
      PlusSquare,
      "Choose Install or Add to Home screen",
      "Confirm Add. Your browser may create a shortcut rather than a separate app.",
    ],
    [
      Smartphone,
      "Open Aura from your Home Screen",
      "Look for the Aura icon alongside your other apps.",
    ],
  ],
  "desktop-edge": [
    [
      Ellipsis,
      "Open Edge’s menu, then Apps",
      "Choose Install this site as an app or Install Aura.",
    ],
    [PlusSquare, "Confirm Install", "Aura will open in its own window."],
  ],
  "windows-firefox": [
    [
      Download,
      "Click Firefox’s web apps button",
      "Look in the address bar. Web apps require Firefox 143 or later on Windows, or version 150 or later for Microsoft Store installs.",
    ],
    [
      PlusSquare,
      "Pin Aura to your taskbar",
      "Open Aura from the Windows taskbar or Start menu. This option is unavailable in private browsing.",
    ],
  ],
  "mac-safari": [
    [
      Share,
      "Open Safari’s File or Share menu",
      "Use the menu at the top of your screen or the Share button in the toolbar.",
    ],
    [PlusSquare, "Choose Add to Dock", "Available in Safari on macOS Sonoma or later."],
    [Smartphone, "Click Add, then open Aura", "Find the Aura icon in your Dock."],
  ],
  android: [
    [Ellipsis, "Open your browser’s menu", "Tap the three dots beside the address bar."],
    [
      PlusSquare,
      "Choose Install app or Add to Home Screen",
      "The wording depends on your browser. Confirm Install or Add if available; otherwise keep a bookmark in this browser.",
    ],
    [
      Smartphone,
      "Open Aura from your Home Screen",
      "Look for the Aura icon alongside your other apps.",
    ],
  ],
  desktop: [
    [
      Download,
      "Look for Install in the address bar",
      "You can also open the browser menu and look for Install Aura or Install this site as an app.",
    ],
    [PlusSquare, "Confirm Install", "Aura will open in its own window."],
  ],
  unsupported: [
    [
      ExternalLink,
      "Open this page in Chrome or Edge",
      "Copy this page’s address and paste it into Chrome or Edge. On a Mac, you can also use Safari.",
    ],
    [Download, "Return to App settings", "Follow the installation steps for that browser."],
  ],
  "in-app": [
    [
      ExternalLink,
      "Open in your main browser",
      "Use this app’s menu to open the page in Safari on iPhone or Chrome on Android. If needed, copy and paste the address.",
    ],
    [Download, "Return to App settings", "Follow the installation steps for that browser."],
  ],
} as const;

export function InstallGuide() {
  const pwa = usePwa();
  const { locale } = useLocale();
  usePortalCatalog(locale);
  const tr = (message: string) => translatePortal(locale, message);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"copied" | "manual">();
  const guide: Guide =
    typeof navigator === "undefined"
      ? "unsupported"
      : installGuide(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  // Share the stable app entry point, without account-specific query parameters.
  const appAddress = typeof window === "undefined" ? "" : `${window.location.origin}/portal`;
  const steps = (
    <ol className="space-y-4" aria-label={tr("Installation steps")}>
      {instructions[guide].map(([Icon, title, description], index) => (
        <li key={title} className="flex gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground"
          >
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {index + 1}. {tr(title)}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{tr(description)}</p>
          </div>
        </li>
      ))}
    </ol>
  );

  return (
    <section className="space-y-4 border-b pb-5" aria-labelledby="install-aura-heading">
      <div className="flex items-center gap-3">
        <img src="/pwa/icon-192.png" alt="" width={48} height={48} className="rounded-xl" />
        <div>
          <h2 id="install-aura-heading" className="font-semibold">
            {tr(pwa.installed ? "Aura is installed" : "Install Aura")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr("Your learning center, one tap away.")}
          </p>
        </div>
      </div>
      {pwa.installed ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-700" />
          {tr("Aura is ready. Open it from your device’s app icons.")}
        </p>
      ) : !pwa.secureContext ? (
        <p role="status" className="text-sm">
          {tr("Open Aura over HTTPS to install the app.")}
        </p>
      ) : !pwa.installationReady ? (
        <div className="space-y-3">
          <p role={pwa.installationError ? "alert" : "status"} className="text-sm">
            {tr(pwa.installationError ?? "Preparing your sign-in for installation…")}
          </p>
          {pwa.installationError && (
            <Button
              variant="outline"
              className="min-h-11"
              onClick={pwa.retryInstallationPreparation}
              disabled={!pwa.online}
            >
              {tr("Try again")}
            </Button>
          )}
        </div>
      ) : (
        <>
          {pwa.canInstall && guide !== "android-huawei" ? (
            <>
              <Button
                className="min-h-11 w-full"
                disabled={busy || !pwa.online}
                onClick={async () => {
                  setBusy(true);
                  setError(false);
                  try {
                    const result = await pwa.install();
                    if (result === "unavailable") setError(true);
                  } catch {
                    setError(true);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Download aria-hidden="true" className="mr-2 h-4 w-4" />
                {tr(busy ? "Opening installer…" : "Install Aura")}
              </Button>
              <p className="text-sm text-muted-foreground">
                {tr("Confirm Install in your browser’s prompt, then open Aura from your device.")}
              </p>
              <details>
                <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium focus-visible:outline focus-visible:outline-2">
                  {tr("Need help installing?")}
                </summary>
                {steps}
              </details>
            </>
          ) : (
            steps
          )}
          {(guide === "in-app" ||
            guide === "unsupported" ||
            guide === "ios-other" ||
            guide === "ios-browser") && (
            <div className="space-y-2">
              <Button
                variant="outline"
                className="min-h-11 w-full"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(appAddress);
                    setCopyStatus("copied");
                  } catch {
                    setCopyStatus("manual");
                  }
                }}
              >
                <Copy aria-hidden="true" className="mr-2 h-4 w-4" />
                {tr("Copy Aura link")}
              </Button>
              {copyStatus === "copied" && (
                <p role="status" className="text-sm">
                  {tr("Link copied. Paste it into your browser.")}
                </p>
              )}
              {copyStatus === "manual" && (
                <label className="block space-y-2 text-sm">
                  <span role="status">
                    {tr("Select and copy this link, then paste it into your browser.")}
                  </span>
                  <input
                    readOnly
                    value={appAddress}
                    onFocus={(event) => event.target.select()}
                    className="min-h-11 w-full rounded-md border bg-background px-3 text-base"
                  />
                </label>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {tr("Installation could not be started. Please try again.")}
            </p>
          )}
          {!pwa.online && (
            <p role="status" className="text-sm">
              {tr("Reconnect to the internet to finish installing Aura.")}
            </p>
          )}
          <details className="text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-medium focus-visible:outline focus-visible:outline-2">
              {tr("Don’t see an install option?")}
            </summary>
            <p className="leading-relaxed text-muted-foreground">
              {tr(
                "Check your app icons first. Use a regular browsing window, update your browser, or open Aura in another browser. Some browsers create a shortcut with fewer app features.",
              )}
            </p>
          </details>
        </>
      )}
    </section>
  );
}

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "./AuthProvider";
import { useLocale } from "@/i18n/LocaleProvider";
import { isAppleMobile, notificationPath } from "@/lib/pwa";
import {
  createInstallController,
  installGuide,
  type InstallNavigator,
  type InstallResult,
} from "@/lib/pwa-install";
import {
  disablePush,
  loadPushPublicKey,
  pushPublicKey,
  syncPushSubscription,
} from "@/lib/web-push";

type PwaContextValue = {
  online: boolean;
  installed: boolean;
  appleMobile: boolean;
  secureContext: boolean;
  notificationPermission: NotificationPermission;
  canInstall: boolean;
  registration?: ServiceWorkerRegistration;
  registrationError: boolean;
  settingsOpen: boolean;
  setSettingsOpen: (value: boolean) => void;
  install: () => Promise<InstallResult>;
  notificationLink: string | null;
  clearNotificationLink: () => void;
  pushEnabled: boolean;
  pushConfigurationLoaded: boolean;
  refreshPush: () => void;
  installationReady: boolean;
  installationError: string | null;
  retryInstallationPreparation: () => void;
};
const Context = createContext<PwaContextValue | null>(null);

export function PwaProvider({ children }: { children: ReactNode }) {
  const { user, demoMode, loading, preparePwaInstallation } = useAuth();
  const { locale } = useLocale();
  const userId = user?.id;
  const [online, setOnline] = useState(true);
  const [installed, setInstalled] = useState(false);
  const [appleMobile, setAppleMobile] = useState(false);
  const [secureContext, setSecureContext] = useState(true);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermission>("default");
  const [canInstall, setCanInstall] = useState(false);
  const installer = useRef<ReturnType<typeof createInstallController> | null>(null);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [registrationError, setRegistrationError] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notificationLink, setNotificationLink] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushConfigurationLoaded, setPushConfigurationLoaded] = useState(Boolean(pushPublicKey));
  const [configuredPushKey, setConfiguredPushKey] = useState(pushPublicKey);
  const [pushVersion, setPushVersion] = useState(0);
  const acceptedUpdate = useRef(false);
  const installedMode = useRef(false);
  const installationConfirmed = useRef(false);
  const [requiresHandoff, setRequiresHandoff] = useState(false);
  const [handoffState, setHandoffState] = useState<{
    userId: string;
    ready: boolean;
    error: string | null;
  } | null>(null);
  const [preparationVersion, setPreparationVersion] = useState(0);
  const installationReady =
    !requiresHandoff ||
    !userId ||
    demoMode ||
    Boolean(handoffState?.userId === userId && handoffState.ready);
  const installationError = handoffState?.userId === userId ? (handoffState?.error ?? null) : null;

  useEffect(() => {
    const guide = installGuide(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
    setRequiresHandoff(guide === "ios" || guide === "ios-browser" || guide === "mac-safari");
  }, []);

  useEffect(() => {
    if (!requiresHandoff || installed || !userId || demoMode || loading || !secureContext) return;
    let disposed = false;
    let preparing = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const prepare = async () => {
      if (preparing || disposed) return;
      preparing = true;
      clearTimeout(timer);
      setHandoffState({ userId, ready: false, error: null });
      if (!online) {
        preparing = false;
        return;
      }
      try {
        const expires = await preparePwaInstallation();
        if (disposed) return;
        setHandoffState({ userId, ready: true, error: null });
        // Renew before the cookie expires, including if the user leaves settings open.
        timer = setTimeout(
          () => void prepare(),
          Math.max(1000, Date.parse(expires) - Date.now() - 4 * 60 * 1000),
        );
      } catch (error) {
        if (!disposed)
          setHandoffState({
            userId,
            ready: false,
            error:
              error instanceof Error
                ? error.message
                : "Your sign-in could not be prepared for installation. Try again.",
          });
      } finally {
        preparing = false;
      }
    };
    const resume = () => {
      if (document.visibilityState === "visible") void prepare();
    };
    void prepare();
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      disposed = true;
      clearTimeout(timer);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [
    requiresHandoff,
    installed,
    userId,
    demoMode,
    loading,
    secureContext,
    online,
    preparePwaInstallation,
    preparationVersion,
    settingsOpen,
  ]);

  useEffect(() => {
    // Sign-in does not need notification configuration or its cross-origin request.
    if (!online || configuredPushKey || loading || !userId || demoMode) return;
    let disposed = false;
    void loadPushPublicKey().finally(() => {
      if (!disposed) {
        setPushConfigurationLoaded(true);
        setConfiguredPushKey(pushPublicKey);
      }
    });
    return () => {
      disposed = true;
    };
  }, [online, configuredPushKey, loading, userId, demoMode]);

  useEffect(() => {
    // Account forms belong to the current account, including across other-tab logout.
    setSettingsOpen(false);
  }, [userId]);

  useEffect(() => {
    const controller = createInstallController(navigator as InstallNavigator, () => {
      setCanInstall(controller.available());
    });
    installer.current = controller;
    const displays = ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"].map(
      (mode) => matchMedia(`(display-mode: ${mode})`),
    );
    const readDisplay = () => {
      const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
      installedMode.current = Boolean(
        installationConfirmed.current || displays.some((display) => display.matches) || standalone,
      );
      setInstalled(installedMode.current);
      controller.setInstalled(installedMode.current);
    };
    readDisplay();
    setSecureContext(window.isSecureContext);
    const readPermission = () =>
      setNotificationPermission(
        typeof Notification === "undefined" ? "default" : Notification.permission,
      );
    readPermission();
    window.addEventListener("focus", readPermission);
    document.addEventListener("visibilitychange", readPermission);
    setAppleMobile(
      isAppleMobile(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
    );
    setOnline(navigator.onLine);
    const connection = () => setOnline(navigator.onLine);
    const beforeInstall = (event: Event) => {
      controller.capture(event);
    };
    const didInstall = () => {
      installationConfirmed.current = true;
      controller.setInstalled(true);
      installedMode.current = true;
      setInstalled(true);
    };
    displays.forEach((display) => display.addEventListener("change", readDisplay));
    window.addEventListener("pageshow", readDisplay);
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", didInstall);
    return () => {
      installer.current = null;
      displays.forEach((display) => display.removeEventListener("change", readDisplay));
      window.removeEventListener("pageshow", readDisplay);
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", didInstall);
      window.removeEventListener("focus", readPermission);
      document.removeEventListener("visibilitychange", readPermission);
    };
  }, []);

  useEffect(() => {
    // The development worker supports push without intercepting Vite/HMR requests.
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    let disposed = false;
    let cleanupRegistration = () => {};
    let lastCheck = 0;
    const controllerChanged = () => {
      if (acceptedUpdate.current) window.location.reload();
    };
    const message = (event: MessageEvent) => {
      if (event.data?.type === "OPEN_NOTIFICATION" && typeof event.data.url === "string") {
        setNotificationLink(notificationPath(event.data.url, window.location.origin));
      }
    };
    navigator.serviceWorker.addEventListener("controllerchange", controllerChanged);
    navigator.serviceWorker.addEventListener("message", message);
    void navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((registered) => {
        if (disposed) return;
        void navigator.serviceWorker.ready.then((ready) => {
          if (!disposed) setRegistration(ready);
        });
        const applyQueuedUpdate = () => {
          if (
            disposed ||
            !installedMode.current ||
            document.visibilityState !== "visible" ||
            !navigator.onLine ||
            !registered.waiting ||
            acceptedUpdate.current
          )
            return;
          // The waiting worker persists the queue across launches. Only this
          // reopening client reloads when the new worker takes control.
          acceptedUpdate.current = true;
          registered.waiting.postMessage({ type: "ACTIVATE_UPDATE" });
        };
        applyQueuedUpdate();
        const trackInstall = () => {
          const installing = registered.installing;
          installing?.addEventListener("statechange", () => {
            if (!disposed && installing.state === "redundant" && !registered.active)
              setRegistrationError(true);
          });
        };
        registered.addEventListener("updatefound", trackInstall);
        trackInstall();
        const checkForUpdate = () => {
          if (document.visibilityState !== "visible" || !navigator.onLine) return;
          if (Date.now() - lastCheck < 60 * 60 * 1000) return;
          lastCheck = Date.now();
          void registered.update().catch(() => {});
        };
        const visibilityChanged = () => {
          applyQueuedUpdate();
          checkForUpdate();
        };
        const pageShown = (event: PageTransitionEvent) => {
          if (event.persisted) visibilityChanged();
        };
        checkForUpdate();
        document.addEventListener("visibilitychange", visibilityChanged);
        window.addEventListener("pageshow", pageShown);
        window.addEventListener("online", checkForUpdate);
        cleanupRegistration = () => {
          registered.removeEventListener("updatefound", trackInstall);
          document.removeEventListener("visibilitychange", visibilityChanged);
          window.removeEventListener("pageshow", pageShown);
          window.removeEventListener("online", checkForUpdate);
        };
      })
      .catch(() => {
        if (!disposed) setRegistrationError(true);
      });
    return () => {
      disposed = true;
      cleanupRegistration();
      navigator.serviceWorker.removeEventListener("controllerchange", controllerChanged);
      navigator.serviceWorker.removeEventListener("message", message);
    };
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => {
      document.documentElement.style.setProperty(
        "--visual-viewport-height",
        `${viewport.height}px`,
      );
      document.documentElement.style.setProperty(
        "--visual-viewport-top",
        `${viewport.offsetTop}px`,
      );
      document.documentElement.dataset.virtualKeyboard =
        window.innerHeight - viewport.height > 150 ? "open" : "closed";
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, []);

  useEffect(() => {
    if (!registration?.pushManager || loading) return;
    let disposed = false;
    setPushEnabled(false);
    const reconcile = async () => {
      if (!userId || demoMode) await disablePush(registration);
      else if (pushConfigurationLoaded) {
        const enabled = await syncPushSubscription(registration, userId, locale);
        if (!disposed) setPushEnabled(enabled);
      }
    };
    void reconcile().catch(() => {
      // An unavailable backend cannot prevent the rest of the portal from working.
    });
    return () => {
      disposed = true;
    };
  }, [
    registration,
    userId,
    demoMode,
    loading,
    locale,
    online,
    pushVersion,
    pushConfigurationLoaded,
    configuredPushKey,
  ]);

  useEffect(() => {
    if (!installed || !userId || demoMode || !secureContext) return;
    // Ask the browser to protect the existing session store from routine eviction.
    // No notification permission is requested here; browsers may decline persistence.
    void navigator.storage
      ?.persisted?.()
      .then((persistent) => {
        if (!persistent) return navigator.storage.persist?.();
      })
      .catch(() => {});
  }, [installed, userId, demoMode, secureContext]);

  return (
    <Context.Provider
      value={{
        online,
        installed,
        appleMobile,
        secureContext,
        notificationPermission,
        canInstall: canInstall && !installed && secureContext,
        registration,
        registrationError,
        settingsOpen,
        setSettingsOpen,
        notificationLink,
        clearNotificationLink: () => setNotificationLink(null),
        pushEnabled,
        pushConfigurationLoaded,
        refreshPush: () => {
          setNotificationPermission(
            typeof Notification === "undefined" ? "default" : Notification.permission,
          );
          setPushVersion((value) => value + 1);
        },
        installationReady,
        installationError,
        retryInstallationPreparation: () => setPreparationVersion((value) => value + 1),
        install: async () => {
          if (!window.isSecureContext || !navigator.onLine) return "unavailable";
          if (!installationReady)
            throw new Error("Your sign-in is still being prepared for installation.");
          const result = (await installer.current?.install()) ?? "unavailable";
          if (result === "accepted") {
            setSettingsOpen(false);
            // Web Install resolves after installation; legacy acceptance still waits for appinstalled.
            if (installer.current?.isInstalled()) {
              installationConfirmed.current = true;
              installedMode.current = true;
              setInstalled(true);
            }
          }
          return result;
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function usePwa() {
  const context = useContext(Context);
  if (!context) throw new Error("PwaProvider is required");
  return context;
}

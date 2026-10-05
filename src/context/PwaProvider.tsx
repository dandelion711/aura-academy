import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "./AuthProvider";
import { useI18n } from "@/i18n/I18nProvider";
import { isAppleMobile, notificationPath, type InstallPromptEvent } from "@/lib/pwa";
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
  waiting?: ServiceWorker;
  registrationError: boolean;
  settingsOpen: boolean;
  setSettingsOpen: (value: boolean) => void;
  install: () => Promise<void>;
  applyUpdate: () => void;
  notificationLink: string | null;
  clearNotificationLink: () => void;
  pushEnabled: boolean;
  pushConfigurationLoaded: boolean;
  refreshPush: () => void;
};
const Context = createContext<PwaContextValue | null>(null);

export function PwaProvider({ children }: { children: ReactNode }) {
  const { user, demoMode, loading } = useAuth();
  const { locale } = useI18n();
  const userId = user?.id;
  const [online, setOnline] = useState(true);
  const [installed, setInstalled] = useState(false);
  const [appleMobile, setAppleMobile] = useState(false);
  const [secureContext, setSecureContext] = useState(true);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermission>("default");
  const [prompt, setPrompt] = useState<InstallPromptEvent>();
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [waiting, setWaiting] = useState<ServiceWorker>();
  const [registrationError, setRegistrationError] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notificationLink, setNotificationLink] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushConfigurationLoaded, setPushConfigurationLoaded] = useState(Boolean(pushPublicKey));
  const [configuredPushKey, setConfiguredPushKey] = useState(pushPublicKey);
  const [pushVersion, setPushVersion] = useState(0);
  const acceptedUpdate = useRef(false);
  const installedMode = useRef(false);

  useEffect(() => {
    if (!online || configuredPushKey) return;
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
  }, [online, configuredPushKey]);

  useEffect(() => {
    // Account forms belong to the current account, including across other-tab logout.
    setSettingsOpen(false);
  }, [userId]);

  useEffect(() => {
    const display = matchMedia("(display-mode: standalone)");
    const fullscreen = matchMedia("(display-mode: fullscreen)");
    const readDisplay = () => {
      const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
      installedMode.current = Boolean(display.matches || fullscreen.matches || standalone);
      setInstalled(installedMode.current);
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
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const didInstall = () => {
      setPrompt(undefined);
      installedMode.current = true;
      setInstalled(true);
    };
    display.addEventListener("change", readDisplay);
    fullscreen.addEventListener("change", readDisplay);
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", didInstall);
    return () => {
      display.removeEventListener("change", readDisplay);
      fullscreen.removeEventListener("change", readDisplay);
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
      setWaiting(undefined);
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
        const checkWaiting = () => {
          if (!disposed) setWaiting(registered.waiting ?? undefined);
        };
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
        checkWaiting();
        applyQueuedUpdate();
        const trackInstall = () => {
          const installing = registered.installing;
          installing?.addEventListener("statechange", () => {
            checkWaiting();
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
    if (!registration?.pushManager || loading || !pushConfigurationLoaded) return;
    let disposed = false;
    setPushEnabled(false);
    const reconcile = async () => {
      if (!userId || demoMode) await disablePush(registration);
      else {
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
        canInstall: Boolean(prompt),
        registration,
        waiting,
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
        install: async () => {
          if (!prompt) return;
          // A captured browser prompt can only be used once, including on failure.
          setPrompt(undefined);
          await prompt.prompt();
          const choice = await prompt.userChoice;
          if (choice.outcome === "accepted") setSettingsOpen(false);
        },
        applyUpdate: () => {
          if (!waiting || !navigator.onLine) return;
          acceptedUpdate.current = true;
          waiting.postMessage({ type: "ACTIVATE_UPDATE" });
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

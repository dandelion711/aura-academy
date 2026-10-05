import { supabase } from "./supabase";
import { applicationServerKey, sameApplicationServerKey } from "./pwa";
import type { Locale } from "@/i18n/locales";

const OWNER = "aura-push-owner";
export let pushPublicKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim() ?? "";
let configurationRequest: Promise<boolean> | null = null;

/** Discover only the public VAPID key when a host omitted its build variable. */
export function loadPushPublicKey(): Promise<boolean> {
  if (pushPublicKey) return Promise.resolve(true);
  if (!supabase) return Promise.resolve(false);
  configurationRequest ??= (async () => {
    try {
      const { data, error } = await supabase!.rpc("get_web_push_public_key");
      if (error || typeof data !== "string") return false;
      applicationServerKey(data);
      pushPublicKey = data;
      return true;
    } catch {
      return false;
    } finally {
      configurationRequest = null;
    }
  })();
  return configurationRequest;
}

export async function schedulePushTest(registration: ServiceWorkerRegistration) {
  if (!supabase) throw new Error("Sign in to enable notifications.");
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) throw new Error("Enable notifications on this device first.");
  const { error } = await supabase.functions.invoke("web-push-test", {
    body: { endpoint: subscription.endpoint },
  });
  if (error) throw new Error("The test could not be scheduled. Wait a minute and try again.");
}

function owner() {
  try {
    return localStorage.getItem(OWNER);
  } catch {
    return null;
  }
}

function setOwner(userId: string | null) {
  try {
    if (userId) localStorage.setItem(OWNER, userId);
    else localStorage.removeItem(OWNER);
  } catch {
    // Without persistent ownership, the next launch safely removes the subscription.
  }
}

async function syncSubscription(
  registration: ServiceWorkerRegistration,
  userId: string,
  locale: Locale,
) {
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return false;
  if (owner() !== userId) {
    await removePush(registration);
    return false;
  }
  // A temporary discovery failure must not revoke an existing, owned subscription.
  if (!pushPublicKey) return false;
  if (
    !sameApplicationServerKey(
      subscription.options.applicationServerKey,
      applicationServerKey(pushPublicKey),
    )
  ) {
    await removePush(registration);
    return false;
  }
  if (navigator.onLine) await savePush(subscription, userId, locale);
  return true;
}

async function savePush(subscription: PushSubscription, userId: string, locale: Locale) {
  if (!supabase) throw new Error("Sign in to enable notifications.");
  const json = subscription.toJSON();
  const { error } = await supabase.rpc("register_web_push", {
    p_user_id: userId,
    p_endpoint: subscription.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
    p_locale: locale,
  });
  if (error) throw new Error("Notifications could not be enabled. Please try again.");
}

async function subscribePush(
  registration: ServiceWorkerRegistration,
  userId: string,
  locale: Locale,
) {
  const key = applicationServerKey(pushPublicKey);
  let subscription = await registration.pushManager.getSubscription();
  if (
    subscription &&
    (owner() !== userId ||
      !sameApplicationServerKey(subscription.options.applicationServerKey, key))
  ) {
    await removePush(registration);
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  });
  try {
    await savePush(subscription, userId, locale);
    setOwner(userId);
  } catch (error) {
    await subscription.unsubscribe();
    setOwner(null);
    throw error;
  }
}

/** Browser unsubscribe also protects shared devices when the server is unreachable. */
async function removePush(registration?: ServiceWorkerRegistration) {
  if (!registration && "serviceWorker" in navigator)
    registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager?.getSubscription();
  let removed = true;
  let serverRemoved = true;
  try {
    if (subscription) {
      // Revoke browser delivery first, even when the backend is unreachable.
      try {
        removed = await subscription.unsubscribe();
      } catch {
        removed = false;
      }
      if (supabase && navigator.onLine) {
        try {
          const { error } = await supabase.rpc("unregister_web_push", {
            p_endpoint: subscription.endpoint,
          });
          serverRemoved = !error;
        } catch {
          serverRemoved = false;
        }
      }
    }
  } finally {
    setOwner(null);
    if (subscription) registration?.active?.postMessage({ type: "CLEAR_NOTIFICATIONS" });
  }
  if (!removed) throw new Error("Notifications could not be disabled. Please try again.");
  // Invalid endpoints are pruned by the sender on the next delivery attempt.
  return serverRemoved;
}

// Serialize reconciliation, account switching and user actions within this tab.
// Cross-tab ownership is also checked by the authenticated registration RPC.
let pending: Promise<unknown> = Promise.resolve();
let actionVersion = 0;
type Reconciliation = {
  registration: ServiceWorkerRegistration;
  key: string;
  subscription: Promise<PushSubscription | null>;
  result: Promise<boolean>;
};
let lastReconciliation: Reconciliation | undefined;
function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = pending.then(operation, operation);
  pending = result.catch(() => {});
  return result;
}
export function syncPushSubscription(
  registration: ServiceWorkerRegistration,
  userId: string,
  locale: Locale,
) {
  const key = JSON.stringify([userId, locale, pushPublicKey, navigator.onLine, actionVersion]);
  const previous = lastReconciliation;
  const subscription = registration.pushManager.getSubscription();
  // Its error is handled by the queued operation, which may still be waiting
  // for an earlier network write when this browser lookup settles.
  void subscription.catch(() => {});
  // Reserve the queue position immediately so logout/account actions cannot
  // overtake this request while its browser subscription lookup is pending.
  const result = serialize(async () => {
    const device = await subscription;
    if (
      previous?.registration === registration &&
      previous.key === key &&
      (await previous.subscription)?.endpoint === device?.endpoint
    )
      return previous.result;
    return syncSubscription(registration, userId, locale);
  });
  // Only consecutive identical requests can share work: intervening locale,
  // account or explicit device actions must retain their position in the queue.
  const current = { registration, key, subscription, result };
  lastReconciliation = current;
  const cleanup = () => {
    if (lastReconciliation === current) lastReconciliation = undefined;
  };
  void result.then(cleanup, cleanup);
  return result;
}
export function enablePush(
  registration: ServiceWorkerRegistration,
  userId: string,
  locale: Locale,
) {
  actionVersion++;
  return serialize(() => subscribePush(registration, userId, locale));
}
export function disablePush(registration?: ServiceWorkerRegistration) {
  actionVersion++;
  return serialize(() => removePush(registration));
}

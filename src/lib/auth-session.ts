import type { Session } from "@supabase/supabase-js";
import type { PortalUser } from "./portal-data.ts";

export class ProfileLoadError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.retryable = retryable;
  }
}

export type AuthState = {
  user: PortalUser | null;
  loading: boolean;
  error: string | null;
  canRetry: boolean;
};

export const initialAuthState: AuthState = {
  user: null,
  loading: true,
  error: null,
  canRetry: false,
};

// One owner for profile requests. A newer session, logout, preview, or unmount
// invalidates every pending result, including failures and retry timers.
export function createAuthSession(options: {
  loadProfile: (session: Session) => Promise<PortalUser>;
  authenticate: (email: string, password: string) => Promise<Session>;
  restore?: () => Promise<Session | null>;
  publish: (state: AuthState) => void;
  delay?: (milliseconds: number) => Promise<void>;
}) {
  const delay = options.delay ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let state = initialAuthState;
  let active = false;
  let revision = 0;
  let manualSignIn = false;
  let initialHandled = false;
  let preview = false;
  let session: Session | null = null;
  let pending: { token: string; promise: Promise<PortalUser | null> } | null = null;
  let restoring: Promise<void> | null = null;

  function publish(next: AuthState) {
    state = next;
    if (active) options.publish(next);
  }

  function clear(user: PortalUser | null = null) {
    revision++;
    pending = null;
    session = null;
    manualSignIn = false;
    initialHandled = true;
    preview = Boolean(user);
    publish({ user, loading: false, error: null, canRetry: false });
  }

  function load(next: Session): Promise<PortalUser | null> {
    if (pending?.token === next.access_token) return pending.promise;
    const request = ++revision;
    const isCurrent = () => active && request === revision;
    session = next;
    const previousUser = state.user?.id === next.user.id ? state.user : null;
    publish({ user: previousUser, loading: !previousUser, error: null, canRetry: false });
    const promise = (async () => {
      // Leave Supabase's synchronous auth callback before querying its Data API.
      await delay(0);
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!isCurrent()) return null;
        try {
          const user = await options.loadProfile(next);
          if (!isCurrent()) return null;
          // Revalidate access, but don't invalidate the portal for identical profiles.
          const unchanged =
            previousUser &&
            previousUser.id === user.id &&
            previousUser.role === user.role &&
            previousUser.name === user.name &&
            previousUser.birthDate === user.birthDate &&
            previousUser.email === user.email &&
            previousUser.initials === user.initials;
          const currentUser = unchanged ? previousUser : user;
          publish({ user: currentUser, loading: false, error: null, canRetry: false });
          return currentUser;
        } catch (error) {
          if (!isCurrent()) return null;
          const retryable = !(error instanceof ProfileLoadError) || error.retryable;
          if (retryable && attempt === 0) {
            await delay(300);
            continue;
          }
          // A network failure is not a logout. Retain a previously loaded profile
          // only for the same account; never admit an inactive/missing profile.
          publish({
            user: retryable ? previousUser : null,
            loading: false,
            error:
              error instanceof Error ? error.message : "Your account profile could not be loaded.",
            canRetry: retryable,
          });
          return null;
        }
      }
      return null;
    })().finally(() => {
      if (isCurrent()) pending = null;
    });
    pending = { token: next.access_token, promise };
    return promise;
  }

  async function signInWith(authenticate: () => Promise<Session>) {
    clear();
    const request = revision;
    manualSignIn = true;
    publish({ ...initialAuthState });
    try {
      const next = await authenticate();
      if (!active || request !== revision) throw new Error("Sign-in was cancelled.");
      manualSignIn = false;
      const user = await load(next);
      if (!user) throw new Error(state.error ?? "Sign-in was cancelled.");
      return user;
    } catch (error) {
      if (active && request === revision) {
        manualSignIn = false;
        publish({ user: null, loading: false, error: null, canRetry: false });
      }
      throw error;
    }
  }

  function restore(): Promise<void> {
    if (restoring) return restoring;
    if (!active || preview || manualSignIn || !options.restore) return Promise.resolve();
    const request = revision;
    publish({ ...state, loading: !state.user, error: null, canRetry: false });
    const operation = (async () => {
      try {
        const next = await options.restore!();
        if (!active || request !== revision) return;
        if (next) await load(next);
        else clear();
      } catch {
        if (!active || request !== revision) return;
        // INITIAL_SESSION(null) can mean a retryable refresh failure. Preserve
        // saved credentials and keep startup recoverable until an explicit read
        // establishes that no session (or installation credential) remains.
        publish({
          ...state,
          loading: false,
          error: "Your sign-in could not be restored. Reconnect and try again.",
          canRetry: true,
        });
      }
    })().finally(() => {
      if (restoring === operation) restoring = null;
    });
    restoring = operation;
    return operation;
  }

  return {
    activate(previewUser: PortalUser | null) {
      active = true;
      initialHandled = false;
      if (previewUser) clear(previewUser);
    },
    dispose() {
      active = false;
      revision++;
      pending = null;
      restoring = null;
    },
    clear,
    restore,
    updateEmail(email: string) {
      if (state.user) publish({ ...state, user: { ...state.user, email } });
    },
    updateProfile(id: string, profile: Pick<PortalUser, "name" | "birthDate" | "initials">) {
      if (!active || state.user?.id !== id) return;
      // A profile read started before saving must not restore the old values.
      revision++;
      pending = null;
      publish({ ...state, user: { ...state.user, ...profile } });
    },
    handleEvent(event: string, next: Session | null) {
      if (!active || preview) return;
      if (event === "INITIAL_SESSION") {
        // Explicit restoration reports its error separately; the SDK's initial
        // event cannot distinguish unavailable refresh from missing credentials.
        if (!next && options.restore) return;
        if (initialHandled) return;
        initialHandled = true;
      }
      // signIn owns its profile load; the SIGNED_IN notification it emits must
      // not start a competing request. A real logout still cancels signIn.
      if (event === "SIGNED_OUT") {
        clear();
        return;
      }
      if (manualSignIn) return;
      if (!next) {
        clear();
        return;
      }
      void load(next);
    },
    signInWith,
    signIn: (email: string, password: string) =>
      signInWith(() => options.authenticate(email, password)),
    async retry() {
      if (active && session && state.canRetry) await load(session);
      else if (active && state.canRetry) await restore();
    },
  };
}

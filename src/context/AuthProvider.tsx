import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { createAuthSession, initialAuthState, ProfileLoadError } from "@/lib/auth-session";
import { demoUsers, type PortalUser, type UserRole } from "@/lib/portal-data";
import { isSupabaseConfigured, PREVIEW_SESSION_KEY, supabase } from "@/lib/supabase";
import { disablePush } from "@/lib/web-push";
import { normalizeProfileInput } from "@/lib/profile";
import { redeemLoginLink } from "@/lib/login-links";
import { createPwaHandoffClient } from "@/lib/pwa-handoff";
import { isRetryableProfileFailure, passwordVerificationMessage } from "@/lib/auth-errors";

type AuthContextValue = {
  user: PortalUser | null;
  loading: boolean;
  demoMode: boolean;
  authError: string | null;
  canRetryProfile: boolean;
  retryProfile: () => Promise<void>;
  preparePwaInstallation: () => Promise<string>;
  supabaseConfigured: boolean;
  signIn: (email: string, password: string) => Promise<PortalUser>;
  signInWithLink: (token: string) => Promise<PortalUser>;
  signInPreview: (role: UserRole) => Promise<PortalUser>;
  updateProfile: (input: { name: string; birthDate: string }) => Promise<void>;
  changeCredentials: (input: {
    email: string;
    currentPassword: string;
    newPassword?: string;
  }) => Promise<{ emailConfirmationRequired: boolean; passwordChanged: boolean }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

async function profileFromSession(session: Session): Promise<PortalUser> {
  const { data, error, status } = await supabase!
    .from("profiles")
    .select("id, role, full_name, birth_date, email, status")
    .eq("id", session.user.id)
    .single();

  if (error || !data)
    throw new ProfileLoadError(
      "Your account profile could not be loaded.",
      isRetryableProfileFailure(status, error),
    );
  if (data.status !== "active")
    throw new ProfileLoadError(
      "Your account is inactive. Contact an administrator for access.",
      false,
    );
  return {
    id: data.id,
    role: data.role as UserRole,
    name: data.full_name,
    birthDate: data.birth_date,
    email: data.email,
    initials: initials(data.full_name),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState(initialAuthState);
  const { user, loading } = authState;
  const [demoMode, setDemoMode] = useState(false);
  const [handoff] = useState(() =>
    supabase ? createPwaHandoffClient({ auth: supabase.auth }) : null,
  );
  const [authSession] = useState(() =>
    createAuthSession({
      loadProfile: profileFromSession,
      publish: setAuthState,
      restore: handoff?.restore,
      authenticate: async (email, password) => {
        if (!supabase)
          throw new Error("Live login is not configured yet. Use the preview options below.");
        await handoff?.cancel();
        await handoff?.revoke().catch(() => {});
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error || !data.session) throw new Error(error?.message ?? "Unable to sign in.");
        return data.session;
      },
    }),
  );

  useEffect(() => {
    const previewRole = localStorage.getItem(PREVIEW_SESSION_KEY) as UserRole | null;
    const previewUser = previewRole ? (demoUsers[previewRole] ?? null) : null;
    setDemoMode(Boolean(previewUser));
    authSession.activate(previewUser);
    if (!supabase) {
      if (!previewUser) authSession.clear();
      return () => authSession.dispose();
    }

    // The SDK's null INITIAL_SESSION can also mean temporarily failed refresh.
    // Explicit restoration distinguishes that case and restores installation cookies.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      authSession.handleEvent(event, session);
    });
    void authSession.restore();
    let disposed = false;
    let recovering = false;
    const resume = () => {
      if (disposed || recovering || !navigator.onLine || document.visibilityState !== "visible")
        return;
      recovering = true;
      void authSession.restore().finally(() => {
        recovering = false;
      });
    };
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      disposed = true;
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
      authSession.dispose();
      void handoff?.cancel();
      data.subscription.unsubscribe();
    };
  }, [authSession, handoff]);

  useEffect(() => {
    if (!authState.canRetry || demoMode) return;
    // A reconnect can fall inside the SDK's refresh-failure cooldown. Retry
    // afterward even if no further visibility/online event arrives.
    const timer = window.setTimeout(() => {
      if (navigator.onLine && document.visibilityState === "visible") void authSession.restore();
    }, 60000);
    return () => window.clearTimeout(timer);
  }, [authState.canRetry, authSession, demoMode]);

  const signIn = async (email: string, password: string) => {
    localStorage.removeItem(PREVIEW_SESSION_KEY);
    setDemoMode(false);
    return authSession.signIn(email, password);
  };

  const signInWithLink = async (token: string) => {
    if (!supabase) throw new Error("Sign-in links are unavailable.");
    const client = supabase;
    localStorage.removeItem(PREVIEW_SESSION_KEY);
    setDemoMode(false);
    return authSession.signInWith(async () => {
      await handoff?.cancel();
      await handoff?.revoke().catch(() => {});
      const tokens = await redeemLoginLink(token);
      const { data, error } = await client.auth.setSession(tokens);
      if (error || !data.session)
        throw new Error(
          "Unable to save your sign-in. Use your email and password or request a new link.",
        );
      return data.session;
    });
  };

  const signInPreview = async (role: UserRole) => {
    await handoff?.cancel();
    await handoff?.revoke().catch(() => {});
    await disablePush().catch(() => {});
    localStorage.setItem(PREVIEW_SESSION_KEY, role);
    setDemoMode(true);
    authSession.clear(demoUsers[role]);
    if (supabase) await supabase.auth.signOut({ scope: "local" });
    return demoUsers[role];
  };

  const changeCredentials: AuthContextValue["changeCredentials"] = async ({
    email,
    currentPassword,
    newPassword,
  }) => {
    if (demoMode) throw new Error("Account changes are unavailable in preview mode.");
    if (!supabase || !user) throw new Error("Your account session is unavailable.");

    const nextEmail = email.trim().toLowerCase();
    const currentEmail = user.email.trim().toLowerCase();
    const nextPassword = newPassword ?? "";
    if (!nextEmail) throw new Error("Email address is required.");
    if (!currentPassword) throw new Error("Enter your current password to confirm this change.");
    if (nextEmail === currentEmail && !nextPassword)
      throw new Error("Enter a new email address or password.");
    if (nextPassword && nextPassword.length < 8)
      throw new Error("New password must contain at least 8 characters.");

    const { error: verificationError } = await supabase.auth.signInWithPassword({
      email: currentEmail,
      password: currentPassword,
    });
    if (verificationError) throw new Error(passwordVerificationMessage(verificationError));

    const { data, error } = await supabase.auth.updateUser(
      {
        ...(nextEmail !== currentEmail ? { email: nextEmail } : {}),
        ...(nextPassword ? { password: nextPassword, current_password: currentPassword } : {}),
      },
      { emailRedirectTo: `${window.location.origin}/portal` },
    );
    if (error) throw new Error(error.message);

    const confirmedEmail = data.user.email?.trim().toLowerCase();
    const emailConfirmationRequired = nextEmail !== currentEmail && confirmedEmail !== nextEmail;
    if (confirmedEmail && confirmedEmail !== currentEmail) {
      authSession.updateEmail(confirmedEmail);
    }

    return { emailConfirmationRequired, passwordChanged: Boolean(nextPassword) };
  };

  const signOut = async () => {
    // Remove this device while the current session can still authorize deletion.
    await disablePush().catch(() => {});
    authSession.clear();
    await handoff?.cancel();
    await handoff?.revoke().catch(() => {});
    localStorage.removeItem(PREVIEW_SESSION_KEY);
    setDemoMode(false);
    if (supabase && !demoMode) await supabase.auth.signOut({ scope: "local" });
  };

  const updateProfile: AuthContextValue["updateProfile"] = async (input) => {
    if (demoMode) throw new Error("Account changes are unavailable in preview mode.");
    if (!supabase || !user) throw new Error("Your account session is unavailable.");
    const profile = normalizeProfileInput(input);
    const { data, error } = await supabase
      .from("profiles")
      .update({ full_name: profile.name, birth_date: profile.birthDate })
      .eq("id", user.id)
      .select("full_name, birth_date")
      .single();
    if (error) throw new Error(error.message);
    authSession.updateProfile(user.id, {
      name: data.full_name,
      birthDate: data.birth_date,
      initials: initials(data.full_name),
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        demoMode,
        authError: authState.error,
        canRetryProfile: authState.canRetry,
        retryProfile: authSession.retry,
        preparePwaInstallation:
          handoff?.prepare ?? (() => Promise.reject(new Error("Sign-in is unavailable."))),
        supabaseConfigured: isSupabaseConfigured,
        signIn,
        signInWithLink,
        signInPreview,
        changeCredentials,
        updateProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

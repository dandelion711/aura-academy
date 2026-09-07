import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { demoUsers, type PortalUser, type UserRole } from "@/lib/portal-data";
import { isSupabaseConfigured, PREVIEW_SESSION_KEY, supabase } from "@/lib/supabase";

type AuthContextValue = {
  user: PortalUser | null;
  loading: boolean;
  demoMode: boolean;
  supabaseConfigured: boolean;
  signIn: (email: string, password: string) => Promise<PortalUser>;
  signInPreview: (role: UserRole) => Promise<PortalUser>;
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
  const { data, error } = await supabase!
    .from("profiles")
    .select("id, role, full_name, email, status")
    .eq("id", session.user.id)
    .single();

  if (error || !data) throw new Error("Your account profile could not be loaded.");
  if (data.status !== "active")
    throw new Error("Your account is inactive. Contact an administrator for access.");
  return {
    id: data.id,
    role: data.role as UserRole,
    name: data.full_name,
    email: data.email,
    initials: initials(data.full_name),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(false);

  useEffect(() => {
    let active = true;
    const supabaseClient = supabase;

    const previewRole = localStorage.getItem(PREVIEW_SESSION_KEY) as UserRole | null;
    if (previewRole && demoUsers[previewRole]) {
      setUser(demoUsers[previewRole]);
      setDemoMode(true);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    if (!isSupabaseConfigured || !supabaseClient) {
      try {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
      return () => {
        active = false;
      };
    }

    supabaseClient.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      if (data.session) {
        try {
          setUser(await profileFromSession(data.session));
        } catch {
          await supabaseClient.auth.signOut();
        }
      }
      setLoading(false);
    });

    const { data: subscription } = supabaseClient.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (localStorage.getItem(PREVIEW_SESSION_KEY)) return;
      if (!session) {
        setUser(null);
        setLoading(false);
        return;
      }
      window.setTimeout(() => {
        profileFromSession(session)
          .then((profile) => active && setUser(profile))
          .catch(async () => {
            if (active) setUser(null);
            await supabaseClient.auth.signOut();
          })
          .finally(() => active && setLoading(false));
      }, 0);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    localStorage.removeItem(PREVIEW_SESSION_KEY);
    setDemoMode(false);
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.session) throw new Error(error?.message ?? "Unable to sign in.");
      try {
        const profile = await profileFromSession(data.session);
        setUser(profile);
        return profile;
      } catch (profileError) {
        await supabase.auth.signOut();
        throw profileError;
      }
    }

    throw new Error("Live login is not configured yet. Use the preview options below.");
  };

  const signInPreview = async (role: UserRole) => {
    if (isSupabaseConfigured && supabase) await supabase.auth.signOut();
    localStorage.setItem(PREVIEW_SESSION_KEY, role);
    setDemoMode(true);
    setUser(demoUsers[role]);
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
    if (verificationError) throw new Error("Your current password is incorrect.");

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
      setUser((current) => (current ? { ...current, email: confirmedEmail } : current));
    }

    return { emailConfirmationRequired, passwordChanged: Boolean(nextPassword) };
  };

  const signOut = async () => {
    if (isSupabaseConfigured && supabase && !demoMode) await supabase.auth.signOut();
    localStorage.removeItem(PREVIEW_SESSION_KEY);
    setDemoMode(false);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        demoMode,
        supabaseConfigured: isSupabaseConfigured,
        signIn,
        signInPreview,
        changeCredentials,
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

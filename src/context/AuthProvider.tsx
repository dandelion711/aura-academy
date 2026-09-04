import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { demoCredentials, demoUsers, type PortalUser, type UserRole } from "@/lib/portal-data";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

type AuthContextValue = {
  user: PortalUser | null;
  loading: boolean;
  demoMode: boolean;
  signIn: (email: string, password: string) => Promise<PortalUser>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const DEMO_SESSION_KEY = "aura-demo-session";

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
    .select("id, role, full_name, email")
    .eq("id", session.user.id)
    .single();

  if (error || !data) throw new Error("Your account profile could not be loaded.");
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

  useEffect(() => {
    let active = true;
    const supabaseClient = supabase;

    if (!isSupabaseConfigured || !supabaseClient) {
      try {
        const role = localStorage.getItem(DEMO_SESSION_KEY) as UserRole | null;
        if (active && role && demoUsers[role]) setUser(demoUsers[role]);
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
      if (!session) {
        setUser(null);
        setLoading(false);
        return;
      }
      window.setTimeout(() => {
        profileFromSession(session)
          .then((profile) => active && setUser(profile))
          .finally(() => active && setLoading(false));
      }, 0);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.session) throw new Error(error?.message ?? "Unable to sign in.");
      const profile = await profileFromSession(data.session);
      setUser(profile);
      return profile;
    }

    const role = (Object.keys(demoCredentials) as UserRole[]).find(
      (key) =>
        demoCredentials[key].email.toLowerCase() === email.toLowerCase() &&
        demoCredentials[key].password === password,
    );
    if (!role) throw new Error("Email or password is incorrect.");
    localStorage.setItem(DEMO_SESSION_KEY, role);
    setUser(demoUsers[role]);
    return demoUsers[role];
  };

  const signOut = async () => {
    if (isSupabaseConfigured && supabase) await supabase.auth.signOut();
    localStorage.removeItem(DEMO_SESSION_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, demoMode: !isSupabaseConfigured, signIn, signOut }}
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

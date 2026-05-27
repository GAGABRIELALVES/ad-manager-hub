import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";
import type { AppRole, AuthProfile } from "@/types/auth";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: AuthProfile | null;
  role: AppRole | null;
  isLoading: boolean;
  isAdmin: boolean;
  isSupervisor: boolean;
  isAgent: boolean;
  isApproved: boolean;
  isActive: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (fullName: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function fetchProfileAndRole(user: User): Promise<{
  profile: AuthProfile | null;
  role: AppRole | null;
}> {
  const [{ data: profile, error: profileError }, { data: roles, error: rolesError }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id),
  ]);

  if (rolesError) throw rolesError;

  let resolvedProfile = (profile as any) ?? null;

  if (!resolvedProfile && (!profileError || profileError.code === "PGRST116")) {
    const { data: createdProfile, error: createError } = await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          email: user.email ?? null,
          full_name:
            user.user_metadata?.full_name ??
            user.user_metadata?.name ??
            user.email?.split("@")[0] ??
            "Usuário",
        },
        { onConflict: "id" },
      )
      .select("*")
      .single();

    if (createError && createError.code !== "23505") {
      throw createError;
    }

    resolvedProfile = (createdProfile as any) ?? null;

    if (!resolvedProfile) {
      const { data: refetchedProfile, error: refetchError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (refetchError) throw refetchError;
      resolvedProfile = (refetchedProfile as any) ?? null;
    }
  }

  if (profileError && profileError.code !== "PGRST116") {
    throw profileError;
  }

  let role: AppRole | null = null;
  if (roles && roles.length > 0) {
    if (roles.some((r: any) => r.role === "admin")) role = "admin";
    else if (roles.some((r: any) => r.role === "supervisor")) role = "supervisor";
    else role = "agent";
  }

  return { profile: resolvedProfile, role };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const lastCheckRef = useRef<number>(0);

  const loadProfile = useCallback(async (authUser: User) => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const { profile, role } = await fetchProfileAndRole(authUser);
        setProfile(profile);
        setRole(role);
        return;
      } catch (err) {
        if (attempt === 1) {
          console.error("Erro carregando profile:", err);
          setProfile(null);
          setRole(null);
          return;
        }
        await delay(150);
      }
    }
  }, []);

  const checkUserActive = useCallback(async (accessToken: string) => {
    const now = Date.now();
    if (now - lastCheckRef.current < 30_000) return; // throttle 30s
    lastCheckRef.current = now;
    try {
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/check-user-active`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
      });
      if (!res.ok) return;
      const json = await res.json();
      if (!json.active) {
        await supabase.auth.signOut();
      }
    } catch (e) {
      console.warn("check-user-active falhou:", e);
    }
  }, []);

  useEffect(() => {
    // Setup listener PRIMEIRO
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setIsLoading(true);
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession?.user) {
        // defer para evitar deadlock
        setTimeout(() => {
          loadProfile(newSession.user).finally(() => setIsLoading(false));
          checkUserActive(newSession.access_token);
        }, 0);
      } else {
        setProfile(null);
        setRole(null);
        setIsLoading(false);
      }
    });

    // Buscar sessão existente
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        loadProfile(data.session.user).finally(() => setIsLoading(false));
        checkUserActive(data.session.access_token);
      } else {
        setIsLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [loadProfile, checkUserActive]);

  // Marcar offline ao fechar aba
  useEffect(() => {
    const handler = () => {
      if (!user || !session) return;
      try {
        const url = `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}`;
        fetch(url, {
          method: "PATCH",
          keepalive: true,
          headers: {
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          },
          body: JSON.stringify({ status: "offline" }),
        });
      } catch {}
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [user, session]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error, data } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.user) {
      await supabase
        .from("profiles")
        .update({ status: "online" })
        .eq("id", data.user.id);
    }
  }, []);

  const signUp = useCallback(
    async (fullName: string, email: string, password: string) => {
      // Validar domínio via edge function
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/validate-signup`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!json.allowed) {
        throw new Error(
          json.message ||
            "O domínio do seu email não é permitido para cadastro nesta plataforma.",
        );
      }

      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/`,
          data: { full_name: fullName },
        },
      });
      if (error) throw error;
    },
    [],
  );

  const signOut = useCallback(async () => {
    if (user) {
      try {
        await supabase.from("profiles").update({ status: "offline" }).eq("id", user.id);
      } catch {}
    }
    await supabase.auth.signOut();
    setProfile(null);
    setRole(null);
  }, [user]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile(user);
  }, [user, loadProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      profile,
      role,
      isLoading,
      isAdmin: role === "admin",
      isSupervisor: role === "supervisor",
      isAgent: role === "agent",
      isApproved: profile?.is_approved === true,
      isActive: profile?.is_active === true,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    }),
    [user, session, profile, role, isLoading, signIn, signUp, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth deve ser usado dentro de <AuthProvider>");
  return ctx;
}

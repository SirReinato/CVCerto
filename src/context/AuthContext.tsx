import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "../infrastructure/supabase/client";
import { SupervisorRepository } from "../infrastructure/supabase/SupervisorRepository";
import type { AiQuotaStatus, AppRole } from "../domain/entities/UserAccess";

const DEFAULT_QUOTA: AiQuotaStatus = {
  usedToday: 0,
  dailyLimit: 10,
  remaining: 10,
  isUnlimited: false,
};

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  accessLoading: boolean;
  role: AppRole;
  isSupervisor: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  aiQuota: AiQuotaStatus;
  refreshAccessProfile: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [accessLoading, setAccessLoading] = useState<boolean>(false);

  const [role, setRole] = useState<AppRole>("user");
  const [isActive, setIsActive] = useState<boolean>(false);
  const [mustChangePassword, setMustChangePassword] = useState<boolean>(false);
  const [aiQuota, setAiQuota] = useState<AiQuotaStatus>(DEFAULT_QUOTA);
  const loadedUserIdRef = useRef<string | null>(null);

  const resetAccessState = useCallback(() => {
    loadedUserIdRef.current = null;
    setRole("user");
    setIsActive(false);
    setMustChangePassword(false);
    setAiQuota(DEFAULT_QUOTA);
    setAccessLoading(false);
  }, []);

  const loadAccessProfile = useCallback(
    async (userId: string, silent = false) => {
      if (!silent) {
        setAccessLoading(true);
      }
      try {
        const [profileRes, rolesRes, usedToday] = await Promise.all([
          supabase
            .from("profiles")
            .select("is_active, must_change_password, daily_ai_quota")
            .eq("id", userId)
            .maybeSingle(),
          supabase.from("user_roles").select("role").eq("user_id", userId),
          SupervisorRepository.getMyDailyUsage(userId),
        ]);

        if (profileRes.error || rolesRes.error) {
          console.error("[AuthContext] Falha ao carregar perfil de acesso (fail-closed):", {
            profileError: profileRes.error,
            rolesError: rolesRes.error,
          });
          setRole("user");
          setIsActive(false);
          setMustChangePassword(false);
          setAiQuota(DEFAULT_QUOTA);
          return;
        }

        const roles = (rolesRes.data ?? []).map((r) => r.role);
        const resolvedRole: AppRole = roles.includes("admin") ? "admin" : "user";
        const isSup = resolvedRole === "admin";
        const active = Boolean(profileRes.data?.is_active);
        const mustChange = Boolean(profileRes.data?.must_change_password);
        const dailyLimit = profileRes.data?.daily_ai_quota ?? 10;

        setRole(resolvedRole);
        setIsActive(active);
        setMustChangePassword(mustChange);
        setAiQuota({
          usedToday,
          dailyLimit,
          remaining: isSup ? 999999 : Math.max(dailyLimit - usedToday, 0),
          isUnlimited: isSup,
        });
        loadedUserIdRef.current = userId;
      } catch (err) {
        console.error("[AuthContext] Exceção ao carregar acesso (fail-closed):", err);
        setRole("user");
        setIsActive(false);
        setMustChangePassword(false);
        setAiQuota(DEFAULT_QUOTA);
      } finally {
        if (!silent) {
          setAccessLoading(false);
        }
      }
    },
    []
  );

  const refreshAccessProfile = useCallback(async () => {
    if (!user) return;
    await loadAccessProfile(user.id, true);
  }, [user, loadAccessProfile]);

  useEffect(() => {
    let isMounted = true;

    const safetyTimeout = setTimeout(() => {
      if (isMounted) setLoading(false);
    }, 4000);

    supabase.auth
      .getSession()
      .then(async ({ data: { session: currentSession } }) => {
        if (!isMounted) return;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        if (currentSession?.user?.id) {
          await loadAccessProfile(currentSession.user.id);
        } else {
          resetAccessState();
        }
        if (isMounted) setLoading(false);
      })
      .catch((err) => {
        console.error("[AuthContext] Erro ao obter sessão:", err);
        if (isMounted) setLoading(false);
      })
      .finally(() => {
        clearTimeout(safetyTimeout);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user?.id) {
        const isSameUser = loadedUserIdRef.current === nextSession.user.id;
        void loadAccessProfile(nextSession.user.id, isSameUser);
      } else {
        resetAccessState();
      }
      setLoading(false);
    });

    return () => {
      isMounted = false;
      clearTimeout(safetyTimeout);
      subscription.unsubscribe();
    };
  }, [loadAccessProfile, resetAccessState]);

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      return { error };
    } catch (err) {
      return { error: err as Error };
    }
  };

  const signUp = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
      });
      return { error };
    } catch (err) {
      return { error: err as Error };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    resetAccessState();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        accessLoading,
        role,
        isSupervisor: role === "admin",
        isActive,
        mustChangePassword,
        aiQuota,
        refreshAccessProfile,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser utilizado dentro de um AuthProvider");
  }
  return context;
};

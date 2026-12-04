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
  applyQuotaResponse: (response?: Response) => boolean;
  refreshAccessProfile: (fresh?: boolean) => Promise<void>;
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
  const currentUserId = useRef<string | null>(null);
  const inFlight = useRef<{userId: string; promise: Promise<void>} | null>(null);
  const quotaRevision = useRef(0);
  const quotaDay = useRef("");
  const loadedUserIdRef = useRef<string | null>(null);

  const resetAccessState = useCallback(() => {
    loadedUserIdRef.current = null;
    inFlight.current = null;
    quotaRevision.current++;
    quotaDay.current = "";
    setRole("user");
    setIsActive(false);
    setMustChangePassword(false);
    setAiQuota(DEFAULT_QUOTA);
    setAccessLoading(false);
  }, []);

  const loadAccessProfile = useCallback(
    (userId: string, silent = false): Promise<void> => {
      if (currentUserId.current !== userId) return Promise.resolve();
      if (inFlight.current?.userId === userId) return inFlight.current.promise;
      const revisionAtStart = quotaRevision.current;
      const isCurrent = () => inFlight.current === entry && currentUserId.current === userId;
      const promise = (async () => {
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

          if (!isCurrent()) return;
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
          if (revisionAtStart === quotaRevision.current) setAiQuota({
            usedToday,
            dailyLimit,
            remaining: isSup ? 999999 : Math.max(dailyLimit - usedToday, 0),
            isUnlimited: isSup,
          });
          loadedUserIdRef.current = userId;
        } catch (err) {
          if (!isCurrent()) return;
          console.error("[AuthContext] Exceção ao carregar acesso (fail-closed):", err);
          setRole("user");
          setIsActive(false);
          setMustChangePassword(false);
          setAiQuota(DEFAULT_QUOTA);
        } finally {
          if (isCurrent()) {
            inFlight.current = null;
            if (!silent) setAccessLoading(false);
          }
        }
      })();
      const entry = { userId, promise };
      inFlight.current = entry;
      return promise;
    },
    []
  );

  const refreshAccessProfile = useCallback(async (fresh = false) => {
    if (!user) return;
    if (fresh) await inFlight.current?.promise;
    await loadAccessProfile(user.id, true);
  }, [user, loadAccessProfile]);

  const applyQuotaResponse = useCallback((response?: Response): boolean => {
    if (!user || currentUserId.current !== user.id) return false;
    const value = response?.headers.get("x-ai-quota");
    if (!value || !/^\d{4}-\d{2}-\d{2},\d+,\d+,\d+$/.test(value)) return false;
    const [date, ...totals] = value.split(",");
    const today = new Intl.DateTimeFormat("sv-SE", {timeZone: "America/Sao_Paulo"}).format(new Date());
    if (date !== today) return false;
    const [usedToday, dailyLimit, remaining] = totals.map(Number);
    quotaRevision.current++;
    const sameDay = quotaDay.current === today;
    quotaDay.current = today;
    setAiQuota(previous => sameDay && usedToday < previous.usedToday ? previous : {
      usedToday, dailyLimit, remaining, isUnlimited: remaining === 999999,
    });
    return true;
  }, [user]);

  useEffect(() => {
    let active = true;
    const safetyTimeout = setTimeout(() => {
      if (active) setLoading(false);
    }, 4000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      clearTimeout(safetyTimeout);
      const nextUserId = nextSession?.user.id ?? null;
      if (currentUserId.current !== nextUserId) {
        currentUserId.current = nextUserId;
        resetAccessState();
      }
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextUserId) {
        const silent = loadedUserIdRef.current === nextUserId;
        if (!silent) setAccessLoading(true);
        // Com o callback finalizado, a consulta pode obter a sessão do cliente.
        setTimeout(() => {
          if (active && currentUserId.current === nextUserId) void loadAccessProfile(nextUserId, silent);
        }, 0);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      currentUserId.current = null;
      inFlight.current = null;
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
        applyQuotaResponse,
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

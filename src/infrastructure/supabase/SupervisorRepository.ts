import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "./client";
import {
  SupervisorUsersListResponseSchema,
  type SupervisorUserItem,
} from "../../domain/entities/UserAccess";

export function getTodayDateSaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}

export async function parseEdgeFunctionError(
  error: unknown,
  fallbackMessage: string
): Promise<Error> {
  if (error instanceof FunctionsHttpError) {
    const status = error.context?.status;
    let bodyMessage = "";
    try {
      const json = (await error.context.json()) as { error?: string; code?: string };
      bodyMessage = json?.error ?? "";
    } catch {
      // Ignora erro de parse do corpo JSON
    }

    if (status === 429) {
      return new Error(
        bodyMessage ||
          "Limite diário de requisições de IA atingido. O saldo renova à meia-noite (Brasília)."
      );
    }

    if (status === 403) {
      return new Error(
        bodyMessage || "Acesso bloqueado: conta inativa ou sem permissão para esta operação."
      );
    }

    if (bodyMessage) {
      return new Error(bodyMessage);
    }
  }

  if (error instanceof Error) {
    return error;
  }

  return new Error(fallbackMessage);
}

export const SupervisorRepository = {
  async getMyDailyUsage(userId: string): Promise<number> {
    const today = getTodayDateSaoPaulo();
    const { data, error } = await supabase
      .from("ai_daily_usage")
      .select("used_count")
      .eq("user_id", userId)
      .eq("usage_date", today)
      .maybeSingle();

    if (error) {
      console.warn("[SupervisorRepository] Erro ao consultar uso diário:", error);
      return 0;
    }

    return data?.used_count ?? 0;
  },

  async listUsers(): Promise<SupervisorUserItem[]> {
    const { data, error } = await supabase.functions.invoke("supervisor-users", {
      body: { action: "list" },
    });

    if (error) {
      throw await parseEdgeFunctionError(error, "Erro ao listar usuários.");
    }

    const parsed = SupervisorUsersListResponseSchema.parse(data);
    return parsed.users;
  },

  async createUser(params: {
    email: string;
    password: string;
    fullName: string;
    dailyAiQuota: number;
  }): Promise<{ userId: string }> {
    const { data, error } = await supabase.functions.invoke("supervisor-users", {
      body: { action: "create", ...params },
    });

    if (error) {
      throw await parseEdgeFunctionError(error, "Erro ao criar usuário.");
    }

    return data as { userId: string };
  },

  async toggleUserActive(userId: string, isActive: boolean): Promise<void> {
    const { error } = await supabase.functions.invoke("supervisor-users", {
      body: { action: "toggle_active", userId, isActive },
    });

    if (error) {
      throw await parseEdgeFunctionError(error, "Erro ao atualizar status do usuário.");
    }
  },

  async updateUserQuota(userId: string, dailyAiQuota: number): Promise<void> {
    const { error } = await supabase.functions.invoke("supervisor-users", {
      body: { action: "update_quota", userId, dailyAiQuota },
    });

    if (error) {
      throw await parseEdgeFunctionError(error, "Erro ao atualizar cota diária.");
    }
  },

  async resetUserPassword(userId: string, newPassword: string): Promise<void> {
    const { error } = await supabase.functions.invoke("supervisor-users", {
      body: { action: "reset_password", userId, newPassword },
    });

    if (error) {
      throw await parseEdgeFunctionError(error, "Erro ao redefinir senha.");
    }
  },

  async deleteUser(userId: string): Promise<void> {
    const { error } = await supabase.functions.invoke("supervisor-users", {
      body: { action: "delete", userId },
    });

    if (error) {
      throw await parseEdgeFunctionError(error, "Erro ao excluir usuário.");
    }
  },
};

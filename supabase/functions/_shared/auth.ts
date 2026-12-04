import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2";

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
};

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Expose-Headers": "x-ai-quota",
  "Access-Control-Allow-Headers": "authorization, x-client-info, x-request-id, apikey, content-type",
};

export function jsonResponse(body: unknown, status = 200, quota?: QuotaStatus): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      ...(quota && { "x-ai-quota": [quota.usage_date, quota.used_count, quota.daily_limit, quota.remaining].join(",") }),
    },
  });
}

export interface QuotaStatus {
  usage_date?: string;
  allowed: boolean;
  used_count: number;
  daily_limit: number;
  remaining: number;
}

export type AuthResult =
  | {
      ok: true;
      user: User;
      adminClient: SupabaseClient;
      isSupervisor: boolean;
      dailyQuota: number;
    }
  | {
      ok: false;
      response: Response;
    };

export async function authenticateActiveUser(req: Request): Promise<AuthResult> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return {
      ok: false,
      response: jsonResponse(
        { error: "Variáveis de ambiente do Supabase não configuradas na Edge Function." },
        500
      ),
    };
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return {
      ok: false,
      response: jsonResponse({ error: "Token de autenticação ausente." }, 401),
    };
  }

  const authClient = createClient(supabaseUrl, supabaseAnonKey);
  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser(token);

  if (authError || !user) {
    return {
      ok: false,
      response: jsonResponse({ error: "Sessão inválida ou expirada." }, 401),
    };
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("is_active, daily_ai_quota")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return {
      ok: false,
      response: jsonResponse({ error: profileError.message }, 500),
    };
  }

  if (!profile || !profile.is_active) {
    return {
      ok: false,
      response: jsonResponse(
        {
          error: "Conta inativa ou aguardando validação do supervisor.",
          code: "ACCOUNT_INACTIVE",
        },
        403
      ),
    };
  }

  const { data: isSupData, error: supError } = await adminClient.rpc("is_supervisor", {
    uid: user.id,
  });

  if (supError) {
    return {
      ok: false,
      response: jsonResponse({ error: supError.message }, 500),
    };
  }

  return {
    ok: true,
    user,
    adminClient,
    isSupervisor: Boolean(isSupData),
    dailyQuota: profile.daily_ai_quota ?? 10,
  };
}

export async function consumeDailyAiQuota(
  adminClient: SupabaseClient,
  userId: string
): Promise<{ ok: true; quota: QuotaStatus } | { ok: false; response: Response }> {
  const usageDate = new Intl.DateTimeFormat("sv-SE", {timeZone: "America/Sao_Paulo"}).format(new Date());
  const { data, error } = await adminClient.rpc("consume_ai_quota", {
    p_user_id: userId,
  });

  if (error) {
    return {
      ok: false,
      response: jsonResponse({ error: error.message }, 500),
    };
  }

  const row = (Array.isArray(data) ? data[0] : data) as QuotaStatus | undefined;

  if (!row || !row.allowed) {
    return {
      ok: false,
      response: jsonResponse(
        {
          error:
            "Limite diário de requisições de IA atingido. O saldo renova à meia-noite (Brasília).",
          code: "QUOTA_EXCEEDED",
          quota: row ?? { allowed: false, used_count: 0, daily_limit: 0, remaining: 0 },
        },
        429
      ),
    };
  }

  return { ok: true, quota: { ...row, usage_date: usageDate } };
}

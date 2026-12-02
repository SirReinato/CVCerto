import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { z } from "https://esm.sh/zod@3.24.2";
import { authenticateActiveUser, corsHeaders, jsonResponse } from "../_shared/auth.ts";

const ActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({
    action: z.literal("create"),
    email: z.string().email(),
    password: z.string().min(6),
    fullName: z.string().trim().min(1),
    dailyAiQuota: z.number().int().min(0).max(1000).default(10),
  }),
  z.object({
    action: z.literal("toggle_active"),
    userId: z.string().uuid(),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal("update_quota"),
    userId: z.string().uuid(),
    dailyAiQuota: z.number().int().min(0).max(1000),
  }),
  z.object({
    action: z.literal("reset_password"),
    userId: z.string().uuid(),
    newPassword: z.string().min(6),
  }),
  z.object({
    action: z.literal("delete"),
    userId: z.string().uuid(),
  }),
]);

function getTodayDateSaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método não suportado." }, 405);
  }

  const auth = await authenticateActiveUser(req);
  if (!auth.ok) return auth.response;

  if (!auth.isSupervisor) {
    return jsonResponse(
      { error: "Acesso restrito ao supervisor.", code: "FORBIDDEN_SUPERVISOR_ONLY" },
      403
    );
  }

  let body: z.infer<typeof ActionSchema>;
  try {
    const raw = await req.json();
    const parsed = ActionSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonResponse(
        { error: "Payload inválido.", details: parsed.error.flatten() },
        400
      );
    }
    body = parsed.data;
  } catch {
    return jsonResponse({ error: "JSON inválido no corpo da requisição." }, 400);
  }

  const { adminClient, user: caller } = auth;

  try {
    switch (body.action) {
      case "list": {
        const today = getTodayDateSaoPaulo();

        const [usersRes, profilesRes, rolesRes, usageRes, appsRes] = await Promise.all([
          adminClient.auth.admin.listUsers({ page: 1, perPage: 200 }),
          adminClient
            .from("profiles")
            .select("id, full_name, is_active, must_change_password, daily_ai_quota, created_at"),
          adminClient.from("user_roles").select("user_id, role"),
          adminClient
            .from("ai_daily_usage")
            .select("user_id, used_count")
            .eq("usage_date", today),
          adminClient
            .from("job_applications")
            .select("user_id, status")
            .not("status", "in", "(rascunho,curriculo_gerado)"),
        ]);

        if (usersRes.error) throw usersRes.error;
        if (profilesRes.error) throw profilesRes.error;
        if (rolesRes.error) throw rolesRes.error;
        if (usageRes.error) throw usageRes.error;
        if (appsRes.error) throw appsRes.error;

        const emailById = new Map<string, string>();
        for (const u of usersRes.data.users) {
          emailById.set(u.id, u.email ?? "");
        }

        const roleById = new Map<string, string>();
        for (const r of rolesRes.data ?? []) {
          if (r.role === "admin" || !roleById.has(r.user_id)) {
            roleById.set(r.user_id, r.role);
          }
        }

        const usageById = new Map<string, number>();
        for (const u of usageRes.data ?? []) {
          usageById.set(u.user_id, u.used_count);
        }

        const sentCountById = new Map<string, number>();
        for (const app of appsRes.data ?? []) {
          sentCountById.set(app.user_id, (sentCountById.get(app.user_id) ?? 0) + 1);
        }

        const users = (profilesRes.data ?? []).map((p) => ({
          id: p.id,
          email: emailById.get(p.id) ?? "",
          fullName: p.full_name || "",
          role: roleById.get(p.id) === "admin" ? "admin" : "user",
          isActive: p.is_active,
          mustChangePassword: p.must_change_password,
          dailyAiQuota: p.daily_ai_quota,
          usedToday: usageById.get(p.id) ?? 0,
          sentApplicationsCount: sentCountById.get(p.id) ?? 0,
          createdAt: p.created_at,
        }));

        return jsonResponse({ users });
      }

      case "create": {
        const { data: created, error: createError } = await adminClient.auth.admin.createUser({
          email: body.email,
          password: body.password,
          email_confirm: true,
          user_metadata: {
            full_name: body.fullName,
            created_by_supervisor: true,
            must_change_password: true,
            daily_ai_quota: body.dailyAiQuota,
          },
        });

        if (createError || !created.user) {
          return jsonResponse(
            { error: createError?.message || "Não foi possível criar o usuário." },
            400
          );
        }

        await adminClient
          .from("profiles")
          .update({
            full_name: body.fullName,
            is_active: true,
            must_change_password: true,
            daily_ai_quota: body.dailyAiQuota,
          })
          .eq("id", created.user.id);

        return jsonResponse({ userId: created.user.id }, 201);
      }

      case "toggle_active": {
        if (body.userId === caller.id && !body.isActive) {
          return jsonResponse(
            { error: "O supervisor não pode desativar a própria conta." },
            400
          );
        }

        const { error: updateError } = await adminClient
          .from("profiles")
          .update({ is_active: body.isActive })
          .eq("id", body.userId);

        if (updateError) throw updateError;

        if (!body.isActive) {
          await adminClient.auth.admin.updateUserById(body.userId, {
            ban_duration: "876000h",
          });
          await adminClient.auth.admin.signOut(body.userId, "global");
        } else {
          await adminClient.auth.admin.updateUserById(body.userId, {
            ban_duration: "none",
          });
        }

        return jsonResponse({ ok: true, isActive: body.isActive });
      }

      case "update_quota": {
        const { error: quotaError } = await adminClient
          .from("profiles")
          .update({ daily_ai_quota: body.dailyAiQuota })
          .eq("id", body.userId);

        if (quotaError) throw quotaError;

        return jsonResponse({ ok: true, dailyAiQuota: body.dailyAiQuota });
      }

      case "reset_password": {
        const { error: authPwdError } = await adminClient.auth.admin.updateUserById(
          body.userId,
          { password: body.newPassword }
        );

        if (authPwdError) throw authPwdError;

        const { error: flagError } = await adminClient
          .from("profiles")
          .update({ must_change_password: true })
          .eq("id", body.userId);

        if (flagError) throw flagError;

        return jsonResponse({ ok: true });
      }

      case "delete": {
        if (body.userId === caller.id) {
          return jsonResponse(
            { error: "O supervisor não pode excluir a própria conta." },
            400
          );
        }

        const { error: deleteError } = await adminClient.auth.admin.deleteUser(body.userId);
        if (deleteError) throw deleteError;

        return jsonResponse({ ok: true });
      }
    }
  } catch (err) {
    return jsonResponse({ error: (err as Error).message || "Erro interno." }, 500);
  }
});

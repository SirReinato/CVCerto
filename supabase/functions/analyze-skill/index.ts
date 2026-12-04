import { z } from "zod";
import { SkillAnalysisSchema } from "../_shared/skillAnalysis.ts";
import { generateWithGemini } from "../_shared/gemini.ts";
import { aiTimings } from "../_shared/aiTimings.ts";
// Supabase Edge Function: analyze-skill
// Runtime: Deno
// Objetivo: Analisar certificados/habilidades via Google Gemini com autenticação, cota diária e sem dados pessoais fixos.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  authenticateActiveUser,
  consumeDailyAiQuota,
  corsHeaders,
  jsonResponse,
} from "../_shared/auth.ts";

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
};

serve(async (req) => {
  const timing = aiTimings(req, "analyze-skill", "v2");
  const response = await handleRequest(req, timing);
  if (req.method !== "OPTIONS") timing.finish(response.status);
  return response;
});

async function handleRequest(req: Request, timing: ReturnType<typeof aiTimings>) {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const auth = await timing.measure("auth", () => authenticateActiveUser(req));
    if (!auth.ok) return auth.response;

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      return jsonResponse(
        { error: "Chave GEMINI_API_KEY não configurada no Supabase Edge Secrets." },
        500
      );
    }

    const input = z.object({
      textDescription: z.string().trim().optional(),
      fileBase64: z.string().optional(),
      fileMimeType: z.string().optional(),
      fileName: z.string().optional(),
      requestId: z.string().optional(),
      currentMasterProfile: z.object({
        personalInfo: z.object({
          fullName: z.string().optional(),
          targetRoleOrTags: z.string().optional(),
        }).optional(),
        certifications: z.array(z.object({ name: z.string() })).optional(),
        education: z.array(z.object({ degree: z.string(), institution: z.string() })).optional(),
        skills: z.array(z.object({ categoryName: z.string() })).optional(),
      }).optional(),
    }).safeParse(await req.json().catch(() => null));
    if (!input.success) return jsonResponse({ error: "Dados da análise inválidos." }, 400);

    const { textDescription, fileBase64, fileMimeType, fileName, currentMasterProfile, requestId } = input.data;
    timing.correlate(requestId);
    if (fileBase64) timing.setFlow("analyze-skill-file");
    if (!textDescription && !(fileBase64 && fileMimeType)) {
      return jsonResponse(
        { error: "Informe uma descrição ou anexe um arquivo de certificado." },
        400
      );
    }

    const quotaResult = await timing.measure("quota", () => consumeDailyAiQuota(auth.adminClient, auth.user.id));
    if (!quotaResult.ok) return quotaResult.response;

    const candidateName =
      currentMasterProfile?.personalInfo?.fullName?.trim() || "o candidato";
    const targetRole =
      currentMasterProfile?.personalInfo?.targetRoleOrTags || "Não informado";
    const certifications = Array.isArray(currentMasterProfile?.certifications)
      ? currentMasterProfile.certifications.map((c: { name?: string }) => c.name).join(", ")
      : "";
    const education = Array.isArray(currentMasterProfile?.education)
      ? currentMasterProfile.education
          .map((e: { degree?: string; institution?: string }) => `${e.degree} (${e.institution})`)
          .join(", ")
      : "";
    const skills = Array.isArray(currentMasterProfile?.skills)
      ? currentMasterProfile.skills
          .map((s: { categoryName?: string }) => s.categoryName)
          .join(", ")
      : "";

    const prompt = `
Você é um Tech Recruiter Sênior e Especialista em Talent Intelligence e Carreiras de TI.
Sua missão é receber um certificado/diploma (via documento/PDF ou texto) ou uma explicação de nova habilidade/curso do profissional ${candidateName}.

DADOS FORNECIDOS PELO CANDIDATO:
${fileName ? `Nome do Arquivo: ${fileName}` : ""}
${textDescription ? `Explicação do Candidato:\n"""\n${textDescription}\n"""` : ""}

PERFIL MESTRE ATUAL DO CANDIDATO:
- Cargo Alvo: ${targetRole}
- Certificações atuais: ${certifications || "Nenhuma cadastrada"}
- Formações atuais: ${education || "Nenhuma cadastrada"}
- Categorias de habilidades: ${skills || "Nenhuma cadastrada"}

DIRETRIZES DA ANÁLISE:
1. Extraia com precisão: Título oficial da certificação/curso/habilidade, Instituição/Plataforma emissora, Carga horária se houver, Ano/Data.
2. Identifique as Hard Skills técnicas adquiridas e palavras-chave ATS de alto valor.
3. Explique o "Impacto na Carreira / Vagas Futuras": quais tipos de vagas essa nova conquista desbloqueia ou fortalece.
4. Crie um "Argumento de Entrevista": frase pronta em 1ª pessoa que o candidato pode usar na entrevista técnica ou com RH para valorizar esse conhecimento.
5. Sugira em qual categoria de habilidades do currículo melhor se encaixa.

Retorne OBRIGATORIAMENTE um JSON estritamente válido seguindo este formato exato:
{
  "type": "certification",
  "typeLabel": "Certificação Oficial",
  "title": "Nome formal da certificação ou habilidade",
  "issuerOrInstitution": "Instituição emissora",
  "dateOrYear": "2026",
  "workload": "40 horas",
  "skillsGained": ["Habilidade 1", "Habilidade 2", "Habilidade 3"],
  "suggestedCategoryName": "Categoria sugerida",
  "careerImpact": "Como essa conquista fortalece o perfil para novas vagas.",
  "interviewTalkingPoints": "Argumento pronto em primeira pessoa demonstrando aplicação prática desse conhecimento.",
  "suggestedResumeText": "Texto padronizado para aparecer no currículo A4 do candidato.",
  "atsKeywords": ["palavra-chave 1", "palavra-chave 2"]
}
`;

    const parts: Array<Record<string, unknown>> = [];
    if (fileBase64 && fileMimeType) {
      parts.push({
        inlineData: {
          mimeType: fileMimeType,
          data: fileBase64,
        },
      });
    }
    parts.push({ text: prompt });

    const generation = await generateWithGemini({
      key: GEMINI_API_KEY, parts, schema: SkillAnalysisSchema, measure: timing.measure,
    });
    if (!generation) return jsonResponse({ error: "O Gemini não concluiu a geração no prazo ou retornou uma resposta inválida." }, 502);
    const { data: parsedResult, model: usedModel } = generation;

    await timing.measure("persist", () => auth.adminClient.from("ai_generations").insert({
      user_id: auth.user.id,
      kind: "analyze_skill",
      model: usedModel,
      prompt_version: "v1",
      request: { fileName: fileName ?? null, hasText: Boolean(textDescription) },
      response: parsedResult,
    }));

    return jsonResponse(parsedResult, 200, quotaResult.quota);
  } catch (error) {
    return jsonResponse({ error: (error as Error).message }, 500);
  }
}

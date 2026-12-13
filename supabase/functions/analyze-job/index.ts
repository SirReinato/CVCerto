import { z } from "zod";
import {
  INTERVIEW_DOSSIER_GENERATION_KIND,
  InterviewDossierResponseSchema,
  JobAnalysisSchema,
} from "../_shared/jobAnalysis.ts";
import { generateWithGemini } from "../_shared/gemini.ts";
import { aiTimings } from "../_shared/aiTimings.ts";
// Supabase Edge Function: analyze-job
// Runtime: Deno
// Objetivo: Analisar o texto da vaga utilizando Google Gemini
// com saída estritamente estruturada (JSON Schema) para o dossiê em 8 seções e cruzamento com o Perfil Mestre.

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
  const timing = aiTimings(req, "analyze-job", "v2");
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

    const input = z.object({
      jobTitle: z.string().optional(),
      companyName: z.string().optional(),
      jobDescription: z.string().trim().min(1),
      masterProfile: z.record(z.string(), z.unknown()),
      requestId: z.string().optional(),
      mode: z.enum(["analysis", "dossier"]).default("analysis"),
      applicationId: z.uuid().optional(),
      refreshDossier: z.boolean().default(false),
    }).safeParse(await req.json().catch(() => null));
    if (!input.success) {
      const missingDescription = input.error.issues.some(issue => issue.path[0] === "jobDescription");
      return jsonResponse({ error: missingDescription ? "Descrição da vaga é obrigatória." : "Dados inválidos para análise." }, 400);
    }
    const { jobTitle, companyName, jobDescription, masterProfile, mode, requestId, refreshDossier } = input.data;
    const applicationId = mode === "dossier" ? input.data.applicationId : undefined;
    if (refreshDossier && !applicationId) {
      return jsonResponse({ error: "Uma candidatura é necessária para atualizar o dossiê." }, 400);
    }

    timing.correlate(requestId);
    if (mode === "dossier") timing.setFlow("analyze-dossier");

    if (applicationId) {
      const { data: application, error: accessError } = await auth.adminClient
        .from("job_applications")
        .select("id")
        .eq("id", applicationId)
        .eq("user_id", auth.user.id)
        .maybeSingle();
      if (accessError) throw accessError;
      if (!application) return jsonResponse({ error: "Candidatura não encontrada." }, 404);
    }

    if (applicationId && !refreshDossier) {
      const { data: saved, error: readError } = await timing.measure("dossier-cache", () =>
        auth.adminClient.from("ai_generations")
          .select("response")
          .eq("user_id", auth.user.id)
          .eq("application_id", applicationId)
          .eq("kind", INTERVIEW_DOSSIER_GENERATION_KIND)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(1)
          .maybeSingle()
      );
      if (readError) throw readError;
      const cached = InterviewDossierResponseSchema.safeParse(saved?.response);
      if (cached.success) return jsonResponse(cached.data);
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      return jsonResponse(
        { error: "Chave GEMINI_API_KEY não configurada no Supabase Edge Secrets." },
        500
      );
    }

    const quotaResult = await timing.measure("quota", () => consumeDailyAiQuota(auth.adminClient, auth.user.id));
    if (!quotaResult.ok) return quotaResult.response;

    const prompt = `
Você é um Tech Recruiter Sênior e Career Coach Executivo especializado na área de Tecnologia.
Sua missão é receber:
1. Perfil Mestre (Base da Verdade do Candidato): Experiências reais, formações, certificações e projetos.
2. Descrição Completa da Vaga (Job Description): Requisitos, escopo, cultura e desafios da empresa contratante.

Gere somente o JSON solicitado para a análise da vaga ou preparação para entrevista.

REGRA DE OURO (SEM ALUCINAÇÃO):
As respostas prontas e argumentos devem usar estritamente fatos reais presentes no Perfil Mestre do candidato. Se a vaga exigir algo que o candidato não possui diretamente, trace paralelos de adaptabilidade rápida com as tecnologias que ele já domina, sem mentir.

DADOS DA VAGA:
Cargo informado: ${jobTitle || "Não informado"}
Empresa informada: ${companyName || "Não informada"}
Descrição Completa:
"""
${jobDescription}
"""

PERFIL MESTRE DO CANDIDATO (FATOS REAIS):
"""
${JSON.stringify(masterProfile)}
"""

Retorne OBRIGATORIAMENTE um JSON estritamente válido seguindo este formato exato:`;
    const analysisFormat = `
{
  "jobTitle": "Cargo Alvo identificado",
  "companyName": "Nome da Empresa identificado",
  "technicalRequirements": ["hard skill 1", "hard skill 2"],
  "softSkills": ["soft skill 1", "soft skill 2"],
  "atsKeywords": ["palavra-chave ATS 1", "palavra-chave ATS 2"],
  "desiredCertifications": ["certificação solicitada"],
  "differentials": ["diferencial solicitado"],
  "matchScores": {
    "overall": 88,
    "technical": 90,
    "behavioral": 86
  },
  "matchedFacts": [
    {
      "factId": "id-do-fato",
      "description": "descrição do fato real no perfil",
      "justification": "por que atende ao requisito da vaga"
    }
  ],
  "gaps": ["requisito não atendido 100%"],
  "recommendedHighlight": "Orientação de quais experiências reais priorizar no currículo.",
  "suggestedCoverLetter": "Apresentação executiva concisa para e-mail da vaga."
}
`;

    // Chamada à API do Gemini
    const dossierFormat = `{
"interviewDossier": {
    "executiveDiagnosis": {
      "targetRole": "${jobTitle || "Cargo Alvo"}",
      "companyName": "${companyName || "Empresa Contratante"}",
      "overallMatchScore": 88,
      "culturalAndTechnicalFit": {
        "immediateStrengths": [
          "Requisito 1 onde o candidato se destaca com folga",
          "Requisito 2 onde o candidato se destaca com folga",
          "Requisito 3 onde o candidato se destaca com folga"
        ],
        "gapsAndOvercomingStrategy": [
          {
            "gap": "Requisito da vaga não atendido 100%",
            "strategy": "Estratégia exata para justificar na conversa com adaptabilidade rápida"
          }
        ],
        "jobSummaryVision": "Síntese em 3 linhas dos reais desafios que a empresa quer resolver."
      }
    },
    "salaryAnalysis": {
      "suggestedCLT": "R$ X.XXX a R$ Y.YYY",
      "suggestedPJ": "R$ X.XXX a R$ Y.YYY",
      "pricingJustification": "Argumento fundamentado na senioridade e escopo.",
      "flexibilityTrigger": "Frase pronta considerando benefícios corporativos."
    },
    "screeningScripts": {
      "elevatorPitch": "Elevator Pitch de 90 segundos em 1ª pessoa.",
      "helpCompanyChallenge": "Resposta conectando dor descrita com habilidade real do candidato.",
      "motivation": "O que motivou a candidatura citando o impacto da empresa.",
      "transitionReason": "Resposta segura focada em expansão técnica."
    },
    "behavioralStarQuestions": [
      {
        "question": "Pergunta STAR 1 (Incidente sob pressão)",
        "situation": "Situação real",
        "task": "Tarefa",
        "action": "Ação",
        "result": "Resultado mensurável",
        "appliedDifferentials": ["✓ ITIL 4", "✓ SLA cumprido"]
      },
      {
        "question": "Pergunta STAR 2 (Divergência técnica)",
        "situation": "Situação",
        "task": "Tarefa",
        "action": "Ação",
        "result": "Resultado",
        "appliedDifferentials": ["✓ Comunicação empática"]
      },
      {
        "question": "Pergunta STAR 3 (Múltiplas demandas simultâneas)",
        "situation": "Situação",
        "task": "Tarefa",
        "action": "Ação",
        "result": "Resultado",
        "appliedDifferentials": ["✓ Matriz de Priorização"]
      }
    ],
    "technicalSabatina": [
      {
        "question": "Pergunta técnica 1",
        "idealAnswer": "Resposta direta e técnica",
        "redFlagsToAvoid": "O que evitar dizer"
      },
      {
        "question": "Pergunta técnica 2",
        "idealAnswer": "Resposta direta e técnica",
        "redFlagsToAvoid": "O que evitar dizer"
      },
      {
        "question": "Pergunta técnica 3",
        "idealAnswer": "Resposta direta e técnica",
        "redFlagsToAvoid": "O que evitar dizer"
      },
      {
        "question": "Pergunta técnica 4",
        "idealAnswer": "Resposta direta e técnica",
        "redFlagsToAvoid": "O que evitar dizer"
      },
      {
        "question": "Pergunta técnica 5",
        "idealAnswer": "Resposta direta e técnica",
        "redFlagsToAvoid": "O que evitar dizer"
      }
    ],
    "maximumSharpness": {
      "realCasesToRemember": ["Case 1", "Case 2", "Case 3"],
      "keyConceptsToReview": ["Conceito 1", "Conceito 2", "Conceito 3", "Conceito 4"],
      "mindsetAndPostureTip": "Dica de postura para a entrevista"
    },
    "smartQuestionsToAsk": {
      "architectureAndProcesses": "Pergunta sobre arquitetura e processos",
      "first90DaysSuccessCriteria": "Pergunta sobre critérios de sucesso nos 90 dias",
      "teamAutonomyAndGrowth": "Pergunta sobre autonomia do time"
    }
  }
}`;
    const parts = [{ text: prompt + (mode === "dossier" ? dossierFormat : analysisFormat) }];
    const generation = mode === "dossier"
      ? await generateWithGemini({
        key: GEMINI_API_KEY, parts, measure: timing.measure, totalMs: 55000, attemptMs: 38000,
        schema: InterviewDossierResponseSchema,
      })
      : await generateWithGemini({
        key: GEMINI_API_KEY, parts, measure: timing.measure,
        schema: JobAnalysisSchema.omit({ interviewDossier: true, interviewPrep: true }),
      });
    if (!generation) return jsonResponse({ error: "O Gemini não concluiu a geração no prazo ou retornou uma resposta inválida." }, 502);
    const { data: analysisResult, model: usedModel } = generation;

    const { error: persistError } = await timing.measure("persist", () => auth.adminClient.from("ai_generations").insert({
      user_id: auth.user.id,
      application_id: applicationId ?? null,
      kind: applicationId ? INTERVIEW_DOSSIER_GENERATION_KIND : "analyze_job",
      model: usedModel,
      prompt_version: mode === "dossier" ? "v2-dossier" : "v2",
      request: { jobTitle: jobTitle ?? null, companyName: companyName ?? null },
      response: analysisResult,
    }));
    if (applicationId && persistError) {
      return jsonResponse({ error: "Não foi possível salvar o dossiê na candidatura." }, 500, quotaResult.quota);
    }

    return jsonResponse(analysisResult, 200, quotaResult.quota);
  } catch (error) {
    return jsonResponse({ error: (error as Error).message }, 500);
  }
}

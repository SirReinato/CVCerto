import { supabase } from "../supabase/client";
import { parseEdgeFunctionError } from "../supabase/SupervisorRepository";
import type { ResumeData } from "../../domain/entities/Resume";
import { JobAnalysisSchema, InterviewDossierResponseSchema, type JobAnalysis, type FullInterviewDossier } from "../../domain/entities/JobAnalysis";

export interface AnalyzeJobParams {
  jobTitle?: string;
  companyName?: string;
  jobDescription: string;
  masterProfile: ResumeData;
}

export interface MockInterviewFeedback {
  score: number;
  verdict: string;
  strengths: string[];
  improvements: string[];
  seniorRefinement: string;
}

const pendingDossiers = new Map<string, Promise<FullInterviewDossier>>();

export const AiJobAnalysisService = {
  /**
   * Envia o texto da vaga para análise estruturada exclusivamente via Edge Function autenticada.
   */
  async analyzeJob(params: AnalyzeJobParams, requestId?: string, onResponse?: (response?: Response) => void): Promise<JobAnalysis> {
    const { data, error, response } = await supabase.functions.invoke("analyze-job", {
      body: { ...params, requestId },
    });

    if (error) {
      throw await parseEdgeFunctionError(
        error,
        "Não foi possível concluir a análise da vaga via servidor."
      );
    }

    const result = JobAnalysisSchema.parse(data);
    onResponse?.(response);
    return result;
  },

  async getDossier(params: AnalyzeJobParams, applicationId: string, refreshDossier = false): Promise<FullInterviewDossier> {
    const pending = pendingDossiers.get(applicationId);
    if (pending) return pending;

    const request = (async () => {
      const { data, error } = await supabase.functions.invoke("analyze-job", {
        body: { ...params, mode: "dossier", applicationId, refreshDossier },
      });
      if (error) throw await parseEdgeFunctionError(error, "Não foi possível gerar o dossiê.");
      return InterviewDossierResponseSchema.parse(data).interviewDossier;
    })();
    pendingDossiers.set(applicationId, request);
    try {
      return await request;
    } finally {
      pendingDossiers.delete(applicationId);
    }
  },

  /**
   * Avalia a resposta do candidato de forma determinística local (sem consumo de cota de IA).
   */
  async evaluateMockInterviewAnswer(params: {
    roleTitle: string;
    companyName: string;
    question: string;
    answer: string;
    idealContext?: string;
  }): Promise<MockInterviewFeedback> {
    const answer = params.answer.trim();
    const wordCount = answer ? answer.split(/\s+/).length : 0;
    const lower = answer.toLowerCase();

    let score = 65;
    const strengths: string[] = [];
    const improvements: string[] = [];

    if (wordCount >= 35) {
      score += 15;
      strengths.push("Boa profundidade e contexto na construção da resposta.");
    } else {
      improvements.push(
        "Detalhe mais o contexto, a ação executada e o resultado obtido (método STAR)."
      );
    }

    if (
      lower.includes("resultado") ||
      lower.includes("sla") ||
      lower.includes("reduz") ||
      lower.includes("melhor") ||
      lower.includes("%")
    ) {
      score += 12;
      strengths.push("Ênfase em resultados mensuráveis e impacto operacional.");
    } else {
      improvements.push("Inclua métricas ou impacto concreto alcançado pela sua atuação.");
    }

    if (
      lower.includes("diagnóstic") ||
      lower.includes("analise") ||
      lower.includes("análise") ||
      lower.includes("processo") ||
      lower.includes("document")
    ) {
      score += 8;
      strengths.push("Demonstrou raciocínio estruturado e boas práticas técnicas.");
    } else {
      improvements.push("Explique o passo a passo técnico ou critério usado na decisão.");
    }

    const cappedScore = Math.min(98, score);
    const verdict =
      cappedScore >= 85
        ? "Excelente"
        : cappedScore >= 75
        ? "Bom"
        : "Pode melhorar";

    return {
      score: cappedScore,
      verdict,
      strengths:
        strengths.length > 0
          ? strengths
          : ["Resposta objetiva e alinhada ao tema da pergunta."],
      improvements:
        improvements.length > 0
          ? improvements
          : ["Mantenha o foco em exemplos reais do seu histórico."],
      seniorRefinement:
        params.idealContext?.trim() ||
        `Para a vaga de ${params.roleTitle} na ${params.companyName}, estruture sua resposta em Situação, Tarefa, Ação e Resultado destacando ferramentas reais e impacto mensurável.`,
    };
  },
};

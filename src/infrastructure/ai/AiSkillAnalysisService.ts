import { supabase } from "../supabase/client";
import { parseEdgeFunctionError } from "../supabase/SupervisorRepository";
import type { ResumeData } from "../../domain/entities/Resume";

export interface AnalyzeSkillParams {
  textDescription?: string;
  fileBase64?: string;
  fileMimeType?: string;
  fileName?: string;
  currentMasterProfile: ResumeData;
}

export interface StructuredSkillResult {
  type: "certification" | "course" | "skill" | "project";
  typeLabel: string;
  title: string;
  issuerOrInstitution: string;
  dateOrYear: string;
  workload?: string;
  skillsGained: string[];
  suggestedCategoryName: string;
  careerImpact: string;
  interviewTalkingPoints: string;
  suggestedResumeText: string;
  atsKeywords: string[];
}

export const AiSkillAnalysisService = {
  /**
   * Analisa um PDF de certificado ou texto livre de habilidade exclusivamente via Edge Function autenticada.
   */
  async analyzeSkill(params: AnalyzeSkillParams, requestId?: string): Promise<StructuredSkillResult> {
    const { data, error } = await supabase.functions.invoke("analyze-skill", {
      body: params,
      headers: requestId ? { "x-request-id": requestId } : undefined,
    });

    if (error) {
      throw await parseEdgeFunctionError(
        error,
        "Não foi possível analisar a habilidade via servidor."
      );
    }

    return data as StructuredSkillResult;
  },
};

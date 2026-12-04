import { SkillAnalysisSchema, type StructuredSkillResult } from "../../../supabase/functions/_shared/skillAnalysis";
export type { StructuredSkillResult };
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

export const AiSkillAnalysisService = {
  /**
   * Analisa um PDF de certificado ou texto livre de habilidade exclusivamente via Edge Function autenticada.
   */
  async analyzeSkill(params: AnalyzeSkillParams, requestId?: string, onResponse?: (response?: Response) => void): Promise<StructuredSkillResult> {
    const { data, error, response } = await supabase.functions.invoke("analyze-skill", {
      body: {
        ...params,
        currentMasterProfile: {
          personalInfo: {
            fullName: params.currentMasterProfile.personalInfo.fullName,
            targetRoleOrTags: params.currentMasterProfile.personalInfo.targetRoleOrTags,
          },
          certifications: params.currentMasterProfile.certifications.map(({ name }) => ({ name })),
          education: params.currentMasterProfile.education.map(({ degree, institution }) => ({ degree, institution })),
          skills: params.currentMasterProfile.skills.map(({ categoryName }) => ({ categoryName })),
        },
      },
      headers: requestId ? { "x-request-id": requestId } : undefined,
    });

    if (error) {
      throw await parseEdgeFunctionError(
        error,
        "Não foi possível analisar a habilidade via servidor."
      );
    }

    const result = SkillAnalysisSchema.parse(data);
    onResponse?.(response);
    return result;
  },
};

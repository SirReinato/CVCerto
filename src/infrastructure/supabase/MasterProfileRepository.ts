import { supabase } from "./client";
import { EMPTY_RESUME_DATA, type ResumeData } from "../../domain/entities/Resume";
import type { FactType, Json } from "../../shared/types/database.types";

export interface MasterFactRow {
  id: string;
  user_id: string;
  type: FactType;
  data: Record<string, unknown>;
  source_resume_id: string | null;
  position: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function createEmptyProfile(email = ""): ResumeData {
  return {
    ...EMPTY_RESUME_DATA,
    personalInfo: {
      ...EMPTY_RESUME_DATA.personalInfo,
      email,
    },
    experiences: [],
    education: [],
    certifications: [],
    skills: [],
    projects: [],
    languages: [],
  };
}

/**
 * Repositório responsável por persistir e carregar o Perfil Mestre (base de fatos reais)
 * do usuário no Supabase sem dados pessoais hardcoded.
 */
export const MasterProfileRepository = {
  /**
   * Busca o perfil mestre do usuário autenticado.
   * Caso ainda não existam registros no banco, retorna um perfil zerado para preenchimento.
   */
  async getOrCreateProfile(userId: string, userEmail = ""): Promise<ResumeData> {
    const { data, error } = await supabase
      .from("master_facts")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true)
      .order("position", { ascending: true });

    if (error) {
      console.error("[MasterProfileRepository] Erro ao buscar fatos:", error);
      throw error;
    }

    const facts = (data as unknown as MasterFactRow[]) || [];

    if (facts.length === 0) {
      return createEmptyProfile(userEmail);
    }

    const profile = createEmptyProfile(userEmail);

    facts.forEach((fact) => {
      const parsedData = fact.data;
      switch (fact.type) {
        case "personal_info":
          if (parsedData.personalInfo) {
            profile.personalInfo = {
              ...profile.personalInfo,
              ...(parsedData.personalInfo as ResumeData["personalInfo"]),
            };
          }
          if (typeof parsedData.summary === "string") {
            profile.summary = parsedData.summary;
          }
          if (Array.isArray(parsedData.languages)) {
            profile.languages = parsedData.languages as string[];
          }
          if (typeof parsedData.additionalInfo === "string") {
            profile.additionalInfo = parsedData.additionalInfo;
          }
          break;
        case "experience":
          profile.experiences.push(parsedData as unknown as ResumeData["experiences"][number]);
          break;
        case "education":
          profile.education.push(parsedData as unknown as ResumeData["education"][number]);
          break;
        case "certification":
          profile.certifications.push(
            parsedData as unknown as ResumeData["certifications"][number]
          );
          break;
        case "skill":
          profile.skills.push(parsedData as unknown as ResumeData["skills"][number]);
          break;
        case "project":
          if (profile.projects) {
            profile.projects.push(parsedData as unknown as NonNullable<ResumeData["projects"]>[number]);
          }
          break;
      }
    });

    const deduplicateById = <T extends { id?: string }>(items: T[]): T[] => {
      const seen = new Set<string>();
      return items.filter((item) => {
        const key = item.id || JSON.stringify(item);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    profile.experiences = deduplicateById(profile.experiences);
    profile.education = deduplicateById(profile.education);
    profile.certifications = deduplicateById(profile.certifications);
    profile.skills = deduplicateById(profile.skills);
    profile.projects = deduplicateById(profile.projects || []);

    return profile;
  },

  /**
   * Salva o perfil mestre completo atomicamente via RPC PostgreSQL `save_master_profile`,
   * sincronizando `public.profiles` e `public.master_facts` na mesma transação.
   */
  async saveProfile(_userId: string, profile: ResumeData): Promise<void> {
    const { error } = await (
      supabase.rpc as unknown as (
        fn: "save_master_profile",
        args: { p_profile: Json }
      ) => Promise<{ error: Error | null }>
    )("save_master_profile", {
      p_profile: profile as unknown as Json,
    });

    if (error) {
      console.error("[MasterProfileRepository] Erro ao salvar perfil:", error);
      throw error;
    }
  },
};

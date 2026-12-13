import { supabase } from "./client";
import type { ApplicationStatus, Json, WorkModel } from "../../shared/types/database.types";
import {
  INTERVIEW_DOSSIER_GENERATION_KIND,
  InterviewDossierResponseSchema,
  type FullInterviewDossier,
  type JobAnalysis,
} from "../../domain/entities/JobAnalysis";
import type { ResumeData } from "../../domain/entities/Resume";
import type { TailoredResumeResult } from "../../domain/rules/ResumeTailoringEngine";

export interface CreateApplicationParams {
  userId: string;
  jobTitle: string;
  companyName: string;
  jobDescription: string;
  sourceUrl?: string;
  analysis?: JobAnalysis;
  salaryMin?: number;
  salaryMax?: number;
  workModel?: WorkModel;
  status?: ApplicationStatus;
  recruiterName?: string;
  recruiterEmail?: string;
  notes?: string;
}

export interface ApplicationItem {
  id: string;
  user_id: string;
  job_id: string;
  status: ApplicationStatus;
  match_overall: number | null;
  match_technical: number | null;
  match_behavioral: number | null;
  work_model: WorkModel | null;
  salary_offered: number | null;
  notes: string | null;
  created_at: string;
  tailored_resume?: ResumeData | null;
  cover_letter?: string | null;
  analysis?: JobAnalysis | null;
  interviewDossier?: FullInterviewDossier;
  jobs?: {
    title: string;
    raw_description?: string;
    source_url?: string | null;
    analysis?: JobAnalysis | null;
    companies?: {
      name: string;
    } | null;
  } | null;
}

export const JobApplicationsRepository = {
  async saveTailoredResume(
    applicationId: string,
    job: { jobDescription: string; sourceUrl?: string; analysis: JobAnalysis },
    tailored: TailoredResumeResult
  ) {
    const { data, error } = await supabase.rpc("save_application_resume", {
      p_application_id: applicationId,
      p_description: job.jobDescription,
      p_source_url: job.sourceUrl ?? null,
      p_analysis: job.analysis as unknown as Json,
      p_resume: tailored.tailoredResume as unknown as Json,
      p_validation_report: tailored.validationReport as unknown as Json,
    });
    if (error) throw error;
    return data;
  },
  /**
   * Cria uma nova candidatura no CRM vinculando empresa, vaga e status inicial
   */
  async createApplication(params: CreateApplicationParams) {
    // 1. Cadastra ou localiza a empresa
    let companyId: string | null = null;
    if (params.companyName) {
      const { data: company } = await supabase
        .from("companies")
        .select("id")
        .eq("user_id", params.userId)
        .eq("name", params.companyName)
        .maybeSingle();

      if (company) {
        companyId = (company as any).id;
      } else {
        const { data: newCompany } = await supabase
          .from("companies")
          .insert({
            user_id: params.userId,
            name: params.companyName,
          } as any)
          .select("id")
          .single();
        companyId = (newCompany as any)?.id || null;
      }
    }

    // 2. Cria o registro da vaga em jobs
    const { data: job, error: jobError } = await supabase
      .from("jobs")
      .insert({
        user_id: params.userId,
        company_id: companyId,
        title: params.jobTitle,
        source_url: params.sourceUrl || null,
        raw_description: params.jobDescription,
        analysis: params.analysis as any,
      } as any)
      .select("id")
      .single();

    if (jobError || !job) {
      throw jobError || new Error("Erro ao cadastrar vaga.");
    }

    // 3. Cria a candidatura em job_applications
    const { data: application, error: appError } = await supabase
      .from("job_applications")
      .insert({
        user_id: params.userId,
        job_id: (job as any).id,
        status: params.status || "curriculo_gerado",
        match_overall: params.analysis?.matchScores.overall || null,
        match_technical: params.analysis?.matchScores.technical || null,
        match_behavioral: params.analysis?.matchScores.behavioral || null,
        salary_range_min: params.salaryMin || null,
        salary_range_max: params.salaryMax || null,
        work_model: params.workModel || "hibrido",
        notes: params.notes || null,
      } as any)
      .select()
      .single();

    if (appError) throw appError;
    return application;
  },

  async listApplications(userId: string, signal: AbortSignal): Promise<ApplicationItem[]> {
    const pageSize = 100;
    const summaries: ApplicationItem[] = [];

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from("job_applications")
        .select("id, user_id, job_id, status, match_overall, match_technical, match_behavioral, work_model, salary_offered, notes, created_at, jobs(title, source_url, companies(name))")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + pageSize - 1)
        .abortSignal(signal);
      if (error) throw error;
      const page = (data ?? []) as unknown as ApplicationItem[];
      summaries.push(...page);
      if (page.length < pageSize) return summaries;
    }
  },

  async getApplicationDetails(app: ApplicationItem, includeDossier = false): Promise<ApplicationItem> {
    if ((!includeDossier || app.id.startsWith("app_")) &&
      app.jobs?.raw_description !== undefined && app.analysis !== undefined) return app;

    const details = "*, jobs(title, raw_description, source_url, analysis, companies(name))";
    const query = supabase.from("job_applications")
      .select(includeDossier ? `${details}, dossier_generations:ai_generations(response)` : details)
      .eq("id", app.id)
      .eq("user_id", app.user_id);
    if (includeDossier) {
      query.eq("dossier_generations.user_id", app.user_id)
        .eq("dossier_generations.kind", INTERVIEW_DOSSIER_GENERATION_KIND)
        .order("created_at", { referencedTable: "dossier_generations", ascending: false })
        .order("id", { referencedTable: "dossier_generations", ascending: false })
        .limit(1, { referencedTable: "dossier_generations" });
    }
    const { data, error } = await query.single();
    if (error) throw error;
    const detail = data as unknown as ApplicationItem & { dossier_generations?: { response: unknown }[] };
    const dossier = InterviewDossierResponseSchema.safeParse(detail.dossier_generations?.[0]?.response);
    const analysis = detail.analysis ?? detail.jobs?.analysis ?? null;
    return {
      ...app,
      jobs: detail.jobs,
      analysis,
      interviewDossier: dossier.success ? dossier.data.interviewDossier : app.interviewDossier,
      cover_letter: detail.cover_letter ?? analysis?.suggestedCoverLetter,
      tailored_resume: detail.tailored_resume,
    };
  },

  async getApplicationResume(app: ApplicationItem): Promise<ResumeData | null> {
    if (app.tailored_resume) return app.tailored_resume;
    const { data, error } = await supabase.from("resume_versions")
      .select("content")
      .eq("application_id", app.id)
      .eq("user_id", app.user_id)
      .order("version", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (data?.content) return data.content as unknown as ResumeData;
    return (await this.getApplicationDetails(app)).tailored_resume ?? null;
  },

  /**
   * Atualiza o status da candidatura (o trigger do Supabase salvará no histórico automaticamente)
   */
  async updateStatus(applicationId: string, newStatus: ApplicationStatus) {
    const { data, error } = await (supabase.from("job_applications") as any)
      .update({ status: newStatus })
      .eq("id", applicationId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Atualiza anotações, contatos e detalhes da candidatura
   */
  async updateNotes(applicationId: string, notes: string) {
    const { data, error } = await (supabase.from("job_applications") as any)
      .update({ notes })
      .eq("id", applicationId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Remove uma candidatura do CRM
   */
  async deleteApplication(applicationId: string): Promise<void> {
    await supabase.from("resume_versions").delete().eq("application_id", applicationId);
    const { error } = await supabase.from("job_applications").delete().eq("id", applicationId);
    if (error) {
      console.error("[JobApplicationsRepository] Erro ao excluir candidatura:", error);
      throw error;
    }
  },
};

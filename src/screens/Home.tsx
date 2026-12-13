import React, { useState, useEffect, Suspense, lazy } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  MasterProfileRepository,
  createEmptyProfile,
} from "../infrastructure/supabase/MasterProfileRepository";
import {
  EMPTY_RESUME_DATA,
  validateProfileReadiness,
  type ResumeData,
} from "../domain/entities/Resume";
import { ResumeCanvas } from "../presentation/components/ResumeCanvas";
import {
  WorkspaceLayout,
  type WorkspaceTab,
} from "../presentation/components/WorkspaceLayout";
import { ResumeVersionsRepository } from "../infrastructure/supabase/ResumeVersionsRepository";
import { DailyJobRadarRepository } from "../infrastructure/supabase/DailyJobRadarRepository";
import { JobApplicationsRepository, type ApplicationItem } from "../infrastructure/supabase/JobApplicationsRepository";
import type { JobAnalysis } from "../domain/entities/JobAnalysis";
import type { TailoredResumeResult } from "../domain/rules/ResumeTailoringEngine";
import type { DailyRadarItem, RadarJobDraft } from "../domain/entities/DailyJobRadar";
import type { ApplicationStatus, WorkModel } from "../shared/types/database.types";
import type { ResumeTemplateType } from "../presentation/templates/ResumePDFTemplate";
import { Loader2 } from "lucide-react";

// Code-Splitting: Carregamento sob demanda das abas mais pesadas
const ProfileEditor = lazy(() =>
  import("../presentation/components/ProfileEditor").then((m) => ({ default: m.ProfileEditor }))
);
const JobAnalyzer = lazy(() =>
  import("../presentation/components/JobAnalyzer").then((m) => ({ default: m.JobAnalyzer }))
);
const ApplicationsKanban = lazy(() =>
  import("../presentation/components/ApplicationsKanban").then((m) => ({ default: m.ApplicationsKanban }))
);
const DashboardMetrics = lazy(() =>
  import("../presentation/components/DashboardMetrics").then((m) => ({ default: m.DashboardMetrics }))
);
const EmailSenderModal = lazy(() =>
  import("../presentation/components/EmailSenderModal").then((m) => ({ default: m.EmailSenderModal }))
);
const JobPortalsView = lazy(() =>
  import("../presentation/components/JobPortalsView").then((m) => ({ default: m.JobPortalsView }))
);
const NewSkillView = lazy(() =>
  import("../presentation/components/NewSkillView").then((m) => ({ default: m.NewSkillView }))
);
const SupervisorPanel = lazy(() =>
  import("../presentation/components/SupervisorPanel").then((m) => ({
    default: m.SupervisorPanel,
  }))
);

const TabLoader: React.FC = () => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      minHeight: "360px",
      gap: "10px",
      color: "#64748b",
      fontSize: "0.9rem",
      fontWeight: 500,
    }}
  >
    <Loader2 size={24} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} />
    <span>Carregando módulo do workspace...</span>
  </div>
);

export const Home: React.FC = () => {
  const { user, signOut, isSupervisor, aiQuota } = useAuth();
  const { showSuccess, showError, showInfo } = useToast();
  const [masterResume, setMasterResume] = useState<ResumeData>(EMPTY_RESUME_DATA);
  const [previewResume, setPreviewResume] = useState<ResumeData>(EMPTY_RESUME_DATA);
  const [activeResumeTitle, setActiveResumeTitle] = useState<string>("Currículo Base Oficial");
  const [currentTab, setCurrentTab] = useState<WorkspaceTab>("preview");
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [selectedAppForEmail, setSelectedAppForEmail] = useState<ApplicationItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [resumeTemplate, setResumeTemplate] = useState<ResumeTemplateType>("geometric");
  const [analyzerDraft, setAnalyzerDraft] = useState<RadarJobDraft | null>(null);

  // Carrega o perfil mestre sincronizado no Supabase (zerado para novos usuários)
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const controller = new AbortController();

    MasterProfileRepository.getOrCreateProfile(user.id, user.email || "")
      .then((profile) => {
        if (!active) return;
        setMasterResume(profile);
        setPreviewResume(profile);
        const readiness = validateProfileReadiness(profile);
        if (!readiness.isReady) {
          setCurrentTab("edit");
          showInfo(
            "Preencha seus dados obrigatórios no Perfil Mestre para liberar a análise de vagas.",
            "Complete seu Perfil"
          );
        }
      })
      .catch(() => {
        if (!active) return;
        const empty = createEmptyProfile(user.email || "");
        setMasterResume(empty);
        setPreviewResume(empty);
        showError("Não foi possível carregar seu Perfil Mestre do servidor.", "Erro de Leitura");
      });

    JobApplicationsRepository.listApplications(user.id, controller.signal).then((apps) => {
      if (!active) return;
      setApplications(current => {
        const currentIds = new Set(current.map(app => app.id));
        return [...current, ...apps.filter(app => !currentIds.has(app.id))];
      });
    }).catch(() => {
      if (active) showError("Não foi possível carregar o histórico de candidaturas.", "Erro de leitura");
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [user?.id, user?.email, showError, showInfo]);

  const handleStatusChange = async (appId: string, newStatus: ApplicationStatus) => {
    try {
      await JobApplicationsRepository.updateStatus(appId, newStatus);
      setApplications((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, status: newStatus } : a))
      );
    } catch {
      showError("Não foi possível atualizar o status da candidatura no banco de dados.", "Erro ao Atualizar");
    }
  };

  const handleDeleteApplication = async (appId: string) => {
    try {
      if (user?.id) {
        await JobApplicationsRepository.deleteApplication(appId);
      }
      setApplications((prev) => prev.filter((a) => a.id !== appId));
      showSuccess("Candidatura excluída com sucesso do CRM.", "Candidatura Removida");
    } catch {
      showError("Não foi possível excluir a candidatura.", "Erro ao Excluir");
    }
  };

  const handleUpdateNotes = async (appId: string, notes: string) => {
    try {
      if (user?.id) {
        await JobApplicationsRepository.updateNotes(appId, notes);
      }
      setApplications((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, notes } : a))
      );
      showSuccess("Anotações da candidatura atualizadas!", "Anotações Salvas");
    } catch {
      showError("Não foi possível salvar as anotações.", "Erro ao Salvar");
    }
  };

  const handleSaveProfile = async (updated: ResumeData) => {
    if (!user?.id) return;
    setIsSaving(true);
    try {
      await MasterProfileRepository.saveProfile(user.id, updated);
      setMasterResume(updated);
      setPreviewResume(updated);
      setActiveResumeTitle(
        `Currículo Base — ${updated.personalInfo.fullName || "Novo Perfil"}`
      );
      showSuccess("Perfil Mestre e Fatos Reais sincronizados com sucesso no Supabase!", "Perfil Salvo");
      setCurrentTab("preview");
    } catch (err) {
      console.error("[Home] Falha ao persistir no Supabase:", err);
      showError(
        (err as Error).message || "Não foi possível salvar seu Perfil Mestre no Supabase.",
        "Erro ao Salvar"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleGenerateTailored = async (
    tailoredResult: TailoredResumeResult,
    jobDetails?: {
      jobTitle: string;
      companyName: string;
      jobDescription: string;
      sourceUrl?: string;
      workModel?: WorkModel;
      applicationId?: string;
      analysis: JobAnalysis;
    }
  ) => {
    if (!tailoredResult.validationReport.isValid) {
      showError(
        "O validador determinístico bloqueou a geração por detectar inconsistência com a Base da Verdade.",
        "Alerta Anti-Invenção"
      );
      return;
    }

    if (jobDetails?.applicationId) {
      try {
        const saved = await JobApplicationsRepository.saveTailoredResume(
          jobDetails.applicationId,
          jobDetails,
          tailoredResult
        );
        setApplications((current) => current.map((app) => app.id === saved.id ? {
          ...app,
          ...saved,
          tailored_resume: tailoredResult.tailoredResume,
          cover_letter: jobDetails.analysis.suggestedCoverLetter,
          analysis: jobDetails.analysis,
          jobs: app.jobs && {
            ...app.jobs,
            raw_description: jobDetails.jobDescription,
            source_url: jobDetails.sourceUrl ?? null,
            analysis: jobDetails.analysis,
          },
        } : app));
      } catch {
        showError("Não foi possível salvar o currículo na candidatura. Tente novamente.", "Erro ao Salvar");
        return;
      }
      setPreviewResume(tailoredResult.tailoredResume);
      setActiveResumeTitle(`Versão Customizada: ${jobDetails.jobTitle} (${jobDetails.companyName})`);
      showSuccess("A versão otimizada foi salva na candidatura.", "Currículo Gerado");
      setCurrentTab("kanban");
      return;
    }

    // Coloca o currículo adaptado na prévia e salva como versão independente.
    setPreviewResume(tailoredResult.tailoredResume);
    setActiveResumeTitle(
      `Versão Customizada: ${jobDetails?.jobTitle || "Vaga"} (${jobDetails?.companyName || "Empresa"})`
    );

    const newAppItem: ApplicationItem = {
      id: `app_${Date.now()}`,
      user_id: user?.id || "local",
      job_id: `job_${Date.now()}`,
      status: "curriculo_gerado",
      match_overall: jobDetails?.analysis?.matchScores?.overall || 90,
      match_technical: jobDetails?.analysis?.matchScores?.technical || 92,
      match_behavioral: jobDetails?.analysis?.matchScores?.behavioral || 88,
      work_model: jobDetails?.workModel || "hibrido",
      salary_offered: null,
      notes: tailoredResult.atsOptimizationSummary,
      created_at: new Date().toISOString(),
      tailored_resume: tailoredResult.tailoredResume,
      cover_letter: jobDetails?.analysis?.suggestedCoverLetter || null,
      analysis: jobDetails?.analysis || null,
      jobs: {
        title: jobDetails?.jobTitle || "Vaga em Análise",
        raw_description: jobDetails?.jobDescription || "",
        source_url: jobDetails?.sourceUrl || null,
        analysis: jobDetails?.analysis || null,
        companies: {
          name: jobDetails?.companyName || "Empresa Cadastrada",
        },
      },
    };

    setApplications((prev) => [newAppItem, ...prev]);

    if (user?.id) {
      try {
        const created: any = await JobApplicationsRepository.createApplication({
          userId: user.id,
          jobTitle: jobDetails?.jobTitle || "Vaga em Análise",
          companyName: jobDetails?.companyName || "Empresa Cadastrada",
          jobDescription: jobDetails?.jobDescription || tailoredResult.atsOptimizationSummary,
          sourceUrl: jobDetails?.sourceUrl,
          workModel: jobDetails?.workModel,
          analysis: jobDetails?.analysis,
        });

        const createdId = created?.id;

        await ResumeVersionsRepository.saveVersion({
          userId: user.id,
          applicationId: createdId || undefined,
          content: tailoredResult.tailoredResume,
          atsScore: jobDetails?.analysis?.matchScores?.overall || 92,
          validationReport: tailoredResult.validationReport,
        });

        if (createdId) {
          setApplications((prev) =>
            prev.filter(a => a.id !== createdId).map(a =>
              a.id === newAppItem.id
                ? { ...a, id: createdId, job_id: created.job_id, tailored_resume: tailoredResult.tailoredResume }
                : a
            )
          );
        }
      } catch (err) {
        console.warn("Persistência no Supabase pendente:", err);
      }
    }

    showSuccess(
      `Currículo gerado para "${jobDetails?.jobTitle || "Vaga"}". Seu currículo base permaneceu 100% intacto e a versão específica foi adicionada ao CRM!`,
      "Currículo Otimizado Gerado"
    );
    setCurrentTab("kanban");
  };

  const [visibleSections, setVisibleSections] = useState({
    summary: true,
    experiences: true,
    education: true,
    certifications: true,
    skills: true,
    projects: true,
    languages: true,
  });

  const handleToggleSection = (sectionKey: string) => {
    setVisibleSections((prev) => ({
      ...prev,
      [sectionKey as keyof typeof prev]: !prev[sectionKey as keyof typeof prev],
    }));
  };

  const handleRestoreBase = () => {
    setPreviewResume(masterResume);
    setActiveResumeTitle(
      `Currículo Base — ${masterResume.personalInfo.fullName || "Oficial"}`
    );
    showInfo("Visualização do Currículo Base Oficial restaurada.", "Currículo Base");
  };

  const handleOpenEmailWithApp = async (app: ApplicationItem) => {
    try {
      setSelectedAppForEmail(await JobApplicationsRepository.getApplicationDetails(app));
      setCurrentTab("email");
    } catch {
      showError("Não foi possível carregar os dados da candidatura.");
    }
  };

  const handleSaveRadarToKanban = async (item: DailyRadarItem): Promise<void> => {
    const created = await DailyJobRadarRepository.saveToKanban(item.id);
    setApplications(current => [{
      ...created,
      jobs: {
        title: item.title,
        source_url: item.source_url,
        raw_description: item.summary_snippet,
        companies: {name: item.company_name},
      },
    }, ...current.filter(app => app.id !== created.id)]);
    showSuccess(`"${item.title}" salva no Kanban como rascunho.`, "Vaga Salva no Kanban");
  };

  const handleSendRadarToAnalyzer = (draft: RadarJobDraft) => {
    setAnalyzerDraft(draft);
    setCurrentTab("analyze");
  };

  const handleAnalyzeApplication = async (app: ApplicationItem) => {
    const details = await JobApplicationsRepository.getApplicationDetails(app);
    const description = details.jobs?.raw_description ?? "";
    const isPreliminary = app.status === "rascunho" && !details.analysis;
    handleSendRadarToAnalyzer({
      applicationId: app.id,
      jobTitle: details.jobs?.title || "Vaga Cadastrada",
      companyName: details.jobs?.companies?.name || "Empresa Confidencial",
      sourceUrl: details.jobs?.source_url ?? "",
      jobDescription: isPreliminary ? "" : description,
      preliminaryDescription: isPreliminary ? description : undefined,
      workModel: app.work_model ?? undefined,
    });
  };

  const handleSaveNewSkill = async (updated: ResumeData, skillTitle: string) => {
    if (!user?.id) return;

    try {
      await MasterProfileRepository.saveProfile(user.id, updated);
      setMasterResume(updated);
      setPreviewResume(updated);
      showSuccess(
        `"${skillTitle}" sincronizada na Base da Verdade e no Currículo Base Oficial!`,
        "Base da Verdade Sincronizada"
      );
    } catch (err) {
      console.error("[Home] Falha ao sincronizar nova habilidade no Supabase:", err);
      showError(
        (err as Error).message || "Não foi possível salvar a nova habilidade no Supabase.",
        "Erro ao Salvar"
      );
      throw err;
    }
  };

  const handleTabChange = (tab: WorkspaceTab) => {
    if (!isSupervisor && (tab === "portals" || tab === "email" || tab === "supervisor")) {
      return;
    }
    setCurrentTab(tab);
  };

  return (
    <WorkspaceLayout
      currentTab={currentTab}
      onTabChange={handleTabChange}
      userEmail={user?.email}
      isSupervisor={isSupervisor}
      aiQuota={aiQuota}
      onSignOut={signOut}
      masterResume={masterResume}
      activeResume={previewResume}
      activeResumeTitle={activeResumeTitle}
      template={resumeTemplate}
      onTemplateChange={setResumeTemplate}
      onRestoreBase={handleRestoreBase}
      applicationsCount={applications.length}
      visibleSections={visibleSections}
      onToggleSection={handleToggleSection}
    >
      <Suspense fallback={<TabLoader />}>
        {currentTab === "kanban" ? (
          <ApplicationsKanban
            applications={applications}
            masterProfile={masterResume}
            onStatusChange={handleStatusChange}
            onSendEmail={isSupervisor ? handleOpenEmailWithApp : undefined}
            onDeleteApplication={handleDeleteApplication}
            onUpdateNotes={handleUpdateNotes}
            onAnalyze={handleAnalyzeApplication}
          />
        ) : currentTab === "portals" && isSupervisor ? (
          <JobPortalsView
            userId={user?.id || ""}
            onSaveRadarToKanban={handleSaveRadarToKanban}
            onSendRadarToAnalyzer={handleSendRadarToAnalyzer}
            onGoToProfile={() => setCurrentTab("edit")}
          />
        ) : currentTab === "metrics" ? (
          <DashboardMetrics applications={applications} />
        ) : currentTab === "email" && isSupervisor ? (
          <EmailSenderModal
            candidateName={masterResume.personalInfo.fullName.replace(/\s+/g, " ").trim()}
            masterProfile={masterResume}
            template={resumeTemplate}
            availableApplications={applications}
            selectedApp={selectedAppForEmail}
            onSent={() => setCurrentTab("kanban")}
          />
        ) : currentTab === "supervisor" && isSupervisor ? (
          <SupervisorPanel />
        ) : currentTab === "analyze" ? (
          <JobAnalyzer
            masterProfile={masterResume}
            initialDraft={analyzerDraft}
            onDraftConsumed={() => setAnalyzerDraft(null)}
            onGoToProfile={() => setCurrentTab("edit")}
            onGenerateResume={handleGenerateTailored}
          />
        ) : currentTab === "edit" ? (
          <ProfileEditor
            data={masterResume}
            onSave={handleSaveProfile}
            isSaving={isSaving}
          />
        ) : currentTab === "skill" ? (
          <NewSkillView
            masterProfile={masterResume}
            onSaveSkill={handleSaveNewSkill}
            onGoToPreview={() => setCurrentTab("preview")}
          />
        ) : (
          <ResumeCanvas
            data={previewResume}
            template={resumeTemplate}
            onTemplateChange={setResumeTemplate}
            visibleSections={visibleSections}
          />
        )}
      </Suspense>
    </WorkspaceLayout>
  );
};
export default Home;

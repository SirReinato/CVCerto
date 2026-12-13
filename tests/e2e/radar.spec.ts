import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";

function resolveSupabaseStorageKey(): string {
  let supabaseUrl = process.env.VITE_SUPABASE_URL || "";

  if (!supabaseUrl) {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      const match = content.match(/^VITE_SUPABASE_URL\s*=\s*(.+)$/m);
      if (match?.[1]) {
        supabaseUrl = match[1].trim().replace(/^["']|["']$/g, "");
      }
    }
  }

  try {
    if (supabaseUrl) {
      const hostname = new URL(supabaseUrl).hostname;
      const projectRef = hostname.split(".")[0] || "placeholder";
      return `sb-${projectRef}-auth-token`;
    }
  } catch {
    // Fallback para placeholder quando URL não estiver configurada
  }

  return "sb-placeholder-auth-token";
}

interface RadarMockState {
  patchedPayloads: Array<{ id: string; body: Record<string, unknown> }>;
  savedResumes: Array<Record<string, unknown>>;
  dossierRequests: string[];
  dossierRefresh?: () => Promise<boolean>;
  dossierJobDescription?: string;
  profileSummary: string;
}

const RADAR_APPLICATION_ID = "00000000-0000-4000-8000-000000000001";

async function setupAuthenticatedRadarMocks(page: Page, sourceItems = false): Promise<RadarMockState> {
  const storageKey = resolveSupabaseStorageKey();
  const todaySaoPaulo = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());

  const mockUser = {
    id: "test-user-1",
    aud: "authenticated",
    role: "authenticated",
    email: "teste@cvcerto.local",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { name: "Usuário Teste" },
    created_at: "2026-11-26T10:00:00.000Z",
  };
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const mockSession = {
    access_token: "mock-access-token-e2e",
    refresh_token: "mock-refresh-token-e2e",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
    user: mockUser,
  };

  await page.addInitScript(
    ({ key, session }) => {
      window.localStorage.setItem(key, JSON.stringify(session));
    },
    { key: storageKey, session: mockSession }
  );

  const mockRun = {
    id: "run-1",
    user_id: "test-user-1",
    run_date: todaySaoPaulo,
    status: "completed",
    source: "adzuna_br",
    error_message: null,
    started_at: "2026-11-26T11:00:00.000Z",
    finished_at: "2026-11-26T11:00:10.000Z",
  };

  const radarItems: Array<Record<string, unknown>> = [
    {
      id: "item-1",
      user_id: "test-user-1",
      run_id: "run-1",
      source: "adzuna_br",
      external_id: "adz-1",
      fingerprint: "fp-1",
      title: "Engenheiro de IA Sênior",
      company_name: "TechIA Brasil",
      location_raw: "Remoto - Brasil",
      work_model: "remoto",
      is_brasilia_df: false,
      summary_snippet: "Atuação com LLMs, RAG e TypeScript.",
      source_url: "https://example.com/vaga-ia-remoto",
      published_at: "2026-11-26T09:00:00.000Z",
      direct_fit_score: 88,
      adaptability_score: 82,
      fit_category: "aderente",
      matched_facts: ["Experiência com LLMs", "TypeScript e RAG"],
      adaptability_notes: "Alinhamento forte com experiência em IA aplicada.",
      triage_status: "nova",
      linked_application_id: null,
      created_at: "2026-11-26T11:00:00.000Z",
      updated_at: "2026-11-26T11:00:00.000Z",
    },
    {
      id: "item-2",
      user_id: "test-user-1",
      run_id: "run-anterior",
      source: "adzuna_br",
      external_id: "adz-2",
      fingerprint: "fp-2",
      title: "Especialista em Automação e Agentes IA",
      company_name: "GovTech BSB",
      location_raw: "Brasília - DF",
      work_model: "hibrido",
      is_brasilia_df: true,
      summary_snippet: "Automação de processos em Brasília-DF.",
      source_url: "https://example.com/vaga-ia-bsb",
      published_at: "2026-11-26T08:00:00.000Z",
      direct_fit_score: 64,
      adaptability_score: 76,
      fit_category: "adaptavel",
      matched_facts: ["Automação de fluxos com agentes IA"],
      adaptability_notes: "Requer adaptação de contexto.",
      triage_status: "nova",
      linked_application_id: null,
      created_at: "2026-11-26T11:00:00.000Z",
      updated_at: "2026-11-26T11:00:00.000Z",
    },
  ];

  const applications: Array<Record<string, unknown>> = [];
  if (sourceItems) {
    Object.assign(radarItems[0], {
      source: "himalayas",
      source_url: "https://careers.example.com/azure?utm_source=api",
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    });
    Object.assign(radarItems[1], {
      source: "jobicy",
      expires_at: new Date(Date.now() - 3_600_000).toISOString(),
    });
  }
  const state: RadarMockState = {
    patchedPayloads: [],
    savedResumes: [],
    dossierRequests: [],
    profileSummary: "Desenvolvimento de sistemas",
  };
  const savedDossiers = new Map<string, unknown>();

  await page.route("**/auth/v1/user*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockUser),
    });
  });

  await page.route("**/auth/v1/token*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockSession),
    });
  });

  await page.route("**/rest/v1/master_facts*", (route) => route.fulfill({
    json: [
      { type: "personal_info", data: {
        summary: state.profileSummary,
        personalInfo: {
          fullName: "Pessoa Teste", targetRoleOrTags: "Dev", city: "Brasília",
          phone: "6100000000", email: "teste@example.invalid",
        },
      } },
      { type: "experience", data: {
        id: "exp-1", company: "Teste", role: "Dev", period: "2024",
        activities: ["Desenvolvimento de sistemas"],
      } },
      { type: "education", data: {
        id: "edu-1", degree: "TI", institution: "Escola", status: "Concluído",
      } },
    ],
  }));

  await page.route("**/rest/v1/profiles*", async (route) => {
    const isSingle = (route.request().headers()["accept"] || "").includes(
      "vnd.pgrst.object+json"
    );
    const profileRow = {
      id: "test-user-1",
      full_name: "Supervisor Radar E2E",
      is_active: true,
      must_change_password: false,
      daily_ai_quota: 10,
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(isSingle ? profileRow : [profileRow]),
    });
  });

  await page.route("**/rest/v1/user_roles*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{ user_id: "test-user-1", role: "admin" }]),
    });
  });

  await page.route("**/rest/v1/ai_daily_usage*", async (route) => {
    const isSingle = (route.request().headers()["accept"] || "").includes(
      "vnd.pgrst.object+json"
    );
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(isSingle ? null : []),
    });
  });

  await page.route("**/rest/v1/resume_versions*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });

  await page.route("**/rest/v1/rpc/save_radar_application", async (route) => {
    const { p_radar_item_id } = route.request().postDataJSON();
    const item = radarItems.find((candidate) => candidate.id === p_radar_item_id);
    if (!item) return route.fulfill({ status: 404 });
    const created = {
      id: RADAR_APPLICATION_ID,
      user_id: "test-user-1",
      job_id: "job-1",
      status: "rascunho",
      match_overall: null,
      match_technical: null,
      match_behavioral: null,
      work_model: item.work_model,
      notes: item.adaptability_notes,
      jobs: {
        title: item.title,
        raw_description: item.summary_snippet,
        source_url: item.source_url,
        companies: { name: item.company_name },
      },
    };
    applications.unshift(created);
    Object.assign(item, { triage_status: "salva_kanban", linked_application_id: created.id });
    await route.fulfill({ json: created });
  });

  await page.route("**/rest/v1/rpc/save_application_resume", async (route) => {
    const body = route.request().postDataJSON();
    const app = applications.find((candidate) => candidate.id === body.p_application_id);
    if (!app) return route.fulfill({ status: 404 });
    state.savedResumes.push(body);
    Object.assign(app, {
      status: app.status === "rascunho" ? "curriculo_gerado" : app.status,
      match_overall: body.p_analysis.matchScores.overall,
    });
    Object.assign(app.jobs as object, { raw_description: body.p_description, analysis: body.p_analysis });
    await route.fulfill({ json: app });
  });

  await page.route("**/functions/v1/analyze-job", async (route) => {
    const input = route.request().postDataJSON();
    if (input.mode === "dossier") {
      expect(input.applicationId).toBe(RADAR_APPLICATION_ID);
      state.dossierRequests.push(input.applicationId);
      if (input.refreshDossier && (await state.dossierRefresh?.()) === false) {
        return route.fulfill({ status: 502, json: { error: "A geração falhou. Tente novamente." } });
      }
      const result = { interviewDossier: {
        executiveDiagnosis: {
          targetRole: "Engenheiro de IA Sênior", companyName: "TechIA Brasil", overallMatchScore: 75,
          culturalAndTechnicalFit: {
            immediateStrengths: [], gapsAndOvercomingStrategy: [],
            jobSummaryVision: input.refreshDossier ? "Diagnóstico atualizado da candidatura" : "Diagnóstico salvo da candidatura",
          },
        },
        salaryAnalysis: { suggestedCLT: "CLT", suggestedPJ: "PJ", pricingJustification: "Faixa", flexibilityTrigger: "Negociação" },
        screeningScripts: { elevatorPitch: "Pitch", helpCompanyChallenge: "Desafio", motivation: "Motivação", transitionReason: "Transição" },
        behavioralStarQuestions: [], technicalSabatina: [],
        maximumSharpness: { realCasesToRemember: [], keyConceptsToReview: [], mindsetAndPostureTip: "Preparação" },
        smartQuestionsToAsk: { architectureAndProcesses: "Processos", first90DaysSuccessCriteria: "Metas", teamAutonomyAndGrowth: "Carreira" },
      } };
      savedDossiers.set(input.applicationId, result);
      return route.fulfill({ json: result });
    }
    return route.fulfill({ json: {
      jobTitle: "Engenheiro de IA Sênior", technicalRequirements: [], softSkills: [],
      atsKeywords: [], desiredCertifications: [], differentials: [], matchedFacts: [], gaps: [],
      matchScores: { overall: 75, technical: 70, behavioral: 80 },
      recommendedHighlight: "Desenvolvimento",
    } });
  });

  await page.route("**/rest/v1/job_applications*", async (route) => {
    const req = route.request();
    const params = new URL(req.url()).searchParams;
    const id = params.get("id")?.slice(3);
    const app = applications.find((candidate) => candidate.id === id);
    if (req.method() === "PATCH" && app) Object.assign(app, req.postDataJSON());
    if (req.method() !== "GET" && req.method() !== "PATCH") {
      return route.fulfill({ status: 405 });
    }
    const readDossier = id && params.get("select")?.includes("dossier_generations:ai_generations(response)");
    if (app && readDossier) {
      expect(params.get("dossier_generations.kind")).toBe("eq.interview_dossier");
      expect(params.get("dossier_generations.user_id")).toBe("eq.test-user-1");
      const response = savedDossiers.get(id);
      return route.fulfill({ json: {
        ...app,
        ...(state.dossierJobDescription && { jobs: { ...app.jobs as object, raw_description: state.dossierJobDescription } }),
        dossier_generations: response ? [{ response }] : [],
      } });
    }
    await route.fulfill({ json: id ? app ?? null : applications });
  });

  await page.route("**/rest/v1/daily_job_radar_runs*", async (route) => {
    const isSingle = (route.request().headers()["accept"] || "").includes("vnd.pgrst.object+json");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(isSingle ? mockRun : [mockRun]),
    });
  });

  await page.route("**/rest/v1/daily_job_radar_items*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const isSingle = (req.headers()["accept"] || "").includes("vnd.pgrst.object+json");

    if (req.method() === "GET") {
      const statusParam = url.searchParams.get("triage_status");
      let filtered = [...radarItems];
      if (statusParam === "not.in.(descartada,salva_kanban)") {
        filtered = filtered.filter((item) => item.triage_status === "nova");
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(isSingle ? filtered[0] ?? null : filtered),
      });
      return;
    }

    if (req.method() === "PATCH") {
      const idFilter = url.searchParams.get("id") || "";
      const targetId = idFilter.replace(/^eq\./, "");
      const body = req.postDataJSON() as Record<string, unknown>;
      state.patchedPayloads.push({ id: targetId, body });

      const updated: Array<Record<string, unknown>> = [];
      for (const item of radarItems) {
        if (!targetId || item.id === targetId) {
          Object.assign(item, body, { updated_at: "2026-11-26T11:20:00.000Z" });
          updated.push(item);
        }
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(isSingle ? updated[0] ?? null : updated),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });

  await page.route("**/functions/v1/daily-ai-jobs-radar*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "already_ran",
        run: mockRun,
        items: radarItems,
      }),
    });
  });

  return state;
}

test.describe("Radar Diário de Vagas IA", () => {
  test("renderiza sem bloquear Portais de Vagas, exibe banner preliminar e recolhe/expande", async ({ page }) => {
    await setupAuthenticatedRadarMocks(page);
    await page.goto("/");

    await page.getByRole("button", { name: /Portais de Vagas/i }).click();

    const radar = page.getByTestId("daily-ai-jobs-radar");
    await expect(radar).toBeVisible();
    await expect(radar.getByText("Triagem preliminar:")).toBeVisible();
    await expect(page.getByTestId("radar-card-item-1")).toBeVisible();
    await expect(page.getByTestId("radar-card-item-2")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Portais de Vagas & Acompanhamento de Processos/i })
    ).toBeVisible();

    await radar.getByRole("button", { name: /^Recolher$/i }).click();
    await expect(page.getByTestId("radar-card-item-1")).toBeHidden();

    await radar.getByRole("button", { name: /^Expandir/i }).click();
    await expect(page.getByTestId("radar-card-item-1")).toBeVisible();
    await expect(page.getByTestId("radar-card-item-2")).toBeVisible();
  });

  test("reabre Portais com os itens atuais sem invocar o Radar concluído", async ({ page }) => {
    await setupAuthenticatedRadarMocks(page);
    let invocations = 0;
    page.on("request", request => {
      if (request.url().includes("/functions/v1/daily-ai-jobs-radar")) invocations++;
    });
    await page.goto("/");
    const portals = page.getByRole("button", { name: /Portais de Vagas/i });
    await portals.click();
    await expect(page.getByTestId("radar-card-item-1")).toBeVisible();
    await page.getByRole("button", { name: /CRM Candidaturas/i }).click();
    await portals.click();
    await expect(page.getByTestId("radar-card-item-1")).toBeVisible();
    expect(invocations).toBe(0);
  });

  test("exibe origem e omite vaga expirada, mesmo no resultado diário em cache", async ({ page }) => {
    await setupAuthenticatedRadarMocks(page, true);
    await page.goto("/");
    await page.getByRole("button", { name: /Portais de Vagas/i }).click();
    const card = page.getByTestId("radar-card-item-1");
    await expect(card.getByRole("link", { name: "Himalayas" })).toHaveAttribute("href", "https://himalayas.app/");
    await expect(card.getByRole("button", { name: "Abrir candidatura" })).toBeVisible();
    await expect(page.getByTestId("radar-card-item-2")).toHaveCount(0);
  });

  test("permite nova tentativa após falha registrada no dia", async ({ page }) => {
    await setupAuthenticatedRadarMocks(page);
    const modes: string[] = [];
    const failedRun = { status: "failed", error_message: "Falha temporária no Radar" };
    await page.route("**/rest/v1/daily_job_radar_runs*", route => route.fulfill({ json: [failedRun] }));
    await page.route("**/functions/v1/daily-ai-jobs-radar*", async route => {
      const { mode } = route.request().postDataJSON();
      modes.push(mode);
      const run = mode === "retry" ? { ...failedRun, status: "completed" } : failedRun;
      await route.fulfill({ json: { status: run.status, run, items: [] } });
    });

    await page.goto("/");
    await page.getByRole("button", { name: /Portais de Vagas/i }).click();
    const retry = page.getByRole("button", { name: /Tentar novamente hoje/i });
    await expect(retry).toBeEnabled();
    await retry.click();
    await expect(retry).toHaveCount(0);
    expect(modes).toEqual(["auto", "retry"]);
  });

  test("aplica filtros rápidos corretamente", async ({ page }) => {
    await setupAuthenticatedRadarMocks(page);
    await page.goto("/");

    await page.getByRole("button", { name: /Portais de Vagas/i }).click();
    const radar = page.getByTestId("daily-ai-jobs-radar");
    await expect(page.getByTestId("radar-card-item-1")).toBeVisible();
    await expect(page.getByTestId("radar-card-item-2")).toBeVisible();

    await radar.getByRole("button", { name: /^Aderentes/i }).click();
    await expect(page.getByTestId("radar-card-item-1")).toBeVisible();
    await expect(page.getByTestId("radar-card-item-2")).toBeHidden();

    await radar.getByRole("button", { name: /^Adaptáveis/i }).click();
    await expect(page.getByTestId("radar-card-item-1")).toBeHidden();
    await expect(page.getByTestId("radar-card-item-2")).toBeVisible();

    await radar.getByRole("button", { name: /^Remoto/i }).click();
    await expect(page.getByTestId("radar-card-item-1")).toBeVisible();
    await expect(page.getByTestId("radar-card-item-2")).toBeHidden();

    await radar.getByRole("button", { name: /^Brasília-DF/i }).click();
    await expect(page.getByTestId("radar-card-item-1")).toBeHidden();
    await expect(page.getByTestId("radar-card-item-2")).toBeVisible();

    await radar.getByRole("button", { name: /^Todas/i }).click();
    await expect(page.getByTestId("radar-card-item-1")).toBeVisible();
    await expect(page.getByTestId("radar-card-item-2")).toBeVisible();
  });

  test("descarta vaga via PATCH e remove o card da lista", async ({ page }) => {
    const state = await setupAuthenticatedRadarMocks(page);
    await page.goto("/");

    await page.getByRole("button", { name: /Portais de Vagas/i }).click();
    const card2 = page.getByTestId("radar-card-item-2");
    await expect(card2).toBeVisible();

    await card2.getByRole("button", { name: /Descartar/i }).click();

    await expect(card2).toBeHidden();
    await expect(page.getByTestId("radar-card-item-1")).toBeVisible();
    expect(state.patchedPayloads).toContainEqual({
      id: "item-2",
      body: { triage_status: "descartada" },
    });
  });

  test("destaca o lote de hoje e filtra as vagas das execuções anteriores", async ({ page }) => {
    await setupAuthenticatedRadarMocks(page);
    await page.goto("/");
    await page.getByRole("button", { name: /Portais de Vagas/i }).click();

    const today = page.getByTestId("radar-card-item-1");
    const previous = page.getByTestId("radar-card-item-2");
    await expect(today.getByText("Atualizada hoje", { exact: true })).toBeVisible();
    await expect(previous).toBeVisible();
    await expect(previous.getByText("Atualizada hoje", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Hoje (1)", exact: true }).click();
    await expect(today).toBeVisible();
    await expect(previous).toHaveCount(0);
  });

  test("move do Radar ao Kanban, gera currículo no mesmo card e encerra a vaga", async ({ page }) => {
    const state = await setupAuthenticatedRadarMocks(page);
    await page.goto("/");

    const portals = page.getByRole("button", { name: /Portais de Vagas/i });
    const kanban = page.getByRole("button", { name: /CRM Candidaturas/i });
    const radarCard = page.getByTestId("radar-card-item-1");
    const jobTitle = "Engenheiro de IA Sênior";

    await portals.click();
    await radarCard.getByRole("button", { name: /Salvar no Kanban/i }).click();
    await expect(radarCard).toHaveCount(0);
    await expect(page.getByText(jobTitle, { exact: true })).toHaveCount(0);
    await kanban.click();
    await portals.click();
    await expect(page.getByTestId("radar-card-item-2")).toBeVisible();
    await expect(radarCard).toHaveCount(0);

    await kanban.click();
    await expect(page.getByRole("heading", { name: "Rascunho", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: jobTitle, exact: true })).toBeVisible();
    await expect(page.getByRole("combobox")).toHaveValue("rascunho");
    await page.getByRole("button", { name: "Analisar vaga", exact: true }).click();

    await expect(page.getByPlaceholder(/Analista de Suporte/)).toHaveValue(jobTitle);
    await expect(page.getByRole("link", { name: "Abrir anúncio da vaga" }))
      .toHaveAttribute("href", "https://example.com/vaga-ia-remoto");
    const description = "Atuar com desenvolvimento de sistemas em TypeScript em uma equipe de produto.";
    const descriptionInput = page.getByPlaceholder(/Cole aqui os requisitos/);
    await expect(descriptionInput).toHaveValue("Atuação com LLMs, RAG e TypeScript.");
    await descriptionInput.fill(description);
    const analysisRequest = page.waitForRequest("**/functions/v1/analyze-job");
    await page.getByRole("button", { name: "Analisar Vaga e Calcular Match" }).click();
    expect((await analysisRequest).postDataJSON().jobDescription).toBe(description);
    await page.getByRole("button", { name: /Gerar Currículo Otimizado/i }).click();

    await expect(page.getByRole("combobox")).toHaveValue("curriculo_gerado");
    await expect(page.getByRole("heading", { name: jobTitle, exact: true })).toHaveCount(1);
    await expect(page.getByText("Match: 75%")).toBeVisible();
    expect(state.savedResumes).toHaveLength(1);
    expect(state.savedResumes[0]).toMatchObject({ p_application_id: RADAR_APPLICATION_ID, p_description: description });

    await page.getByRole("combobox").selectOption("vaga_encerrada");
    await expect(page.getByRole("combobox")).toHaveValue("vaga_encerrada");
    await page.reload();
    await kanban.click();
    await expect(page.getByRole("heading", { name: "Vaga encerrada", exact: true })).toBeVisible();
    await expect(page.getByRole("combobox")).toHaveValue("vaga_encerrada");
    await expect(page.getByRole("heading", { name: jobTitle, exact: true })).toHaveCount(1);
  });

  test("reabre o dossiê salvo e só exibe uma nova versão após atualização bem-sucedida", async ({ page }) => {
    const state = await setupAuthenticatedRadarMocks(page);
    await page.goto("/");

    await page.getByRole("button", { name: /Portais de Vagas/i }).click();
    const radarCard = page.getByTestId("radar-card-item-1");
    await radarCard.getByRole("button", { name: "Salvar no Kanban" }).click();
    await expect(radarCard).toHaveCount(0);

    const kanban = page.getByRole("button", { name: /CRM Candidaturas/i });
    const tips = page.getByRole("button", { name: "Dicas & Vaga" });
    const dossier = page.getByRole("dialog", { name: "Dossiê de entrevista" });
    const generate = dossier.getByRole("button", { name: "Gerar dossiê de entrevista" });
    const refresh = dossier.getByRole("button", { name: "Atualizar dossiê", exact: true });
    const savedText = dossier.getByText("Diagnóstico salvo da candidatura");
    await kanban.click();
    await tips.click();
    await generate.click();
    await expect(savedText).toBeVisible();
    await dossier.getByRole("button", { name: "Fechar Modal" }).click();

    state.profileSummary = "Atuação atual em desenvolvimento e Azure";
    state.dossierJobDescription = "Descrição revisada com atividades de integração.";
    await page.reload();
    await kanban.click();
    await tips.click();
    await expect(savedText).toBeVisible();
    await expect(generate).toHaveCount(0);
    expect(state.dossierRequests).toEqual([RADAR_APPLICATION_ID]);

    const failedRefresh = Promise.withResolvers<boolean>();
    state.dossierRefresh = () => failedRefresh.promise;
    const request = page.waitForRequest(request =>
      request.method() === "POST" && request.url().endsWith("/functions/v1/analyze-job")
    );
    await refresh.click();
    expect((await request).postDataJSON()).toMatchObject({
      applicationId: RADAR_APPLICATION_ID,
      refreshDossier: true,
      jobDescription: state.dossierJobDescription,
      masterProfile: { summary: state.profileSummary },
    });
    await expect(dossier.getByRole("button", { name: "Atualizando dossiê…" })).toBeDisabled();
    await expect(savedText).toBeVisible();
    failedRefresh.resolve(false);
    await expect(dossier.getByRole("alert")).toContainText("O dossiê salvo continua disponível.");
    await expect(savedText).toBeVisible();

    await page.reload();
    await kanban.click();
    await tips.click();
    await expect(savedText).toBeVisible();
    expect(state.dossierRequests).toHaveLength(2);

    state.dossierRefresh = async () => true;
    await refresh.click();
    const updatedText = dossier.getByText("Diagnóstico atualizado da candidatura");
    await expect(updatedText).toBeVisible();
    await expect(savedText).toHaveCount(0);

    await page.reload();
    await kanban.click();
    await tips.click();
    await expect(updatedText).toBeVisible();
    expect(state.dossierRequests).toHaveLength(3);
  });

  test("envia vaga para JobAnalyzer com pré-preenchimento de consumo único", async ({ page }) => {
    await setupAuthenticatedRadarMocks(page);
    await page.goto("/");

    await page.getByRole("button", { name: /Portais de Vagas/i }).click();
    const card1 = page.getByTestId("radar-card-item-1");
    await expect(card1).toBeVisible();

    await card1.getByRole("button", { name: /Analisar no JobAnalyzer/i }).click();

    const titleInput = page.locator('input[placeholder*="Analista de Suporte"]');
    const companyInput = page.locator('input[placeholder*="Stefanini"]');
    const urlInput = page.locator('input[placeholder*="gupy.io"]');
    const descriptionTextarea = page.locator("textarea");

    await expect(titleInput).toHaveValue("Engenheiro de IA Sênior");
    await expect(companyInput).toHaveValue("TechIA Brasil");
    await expect(urlInput).toHaveValue("https://example.com/vaga-ia-remoto");
    await expect(descriptionTextarea).toHaveValue("Atuação com LLMs, RAG e TypeScript.");

    await page.getByRole("button", { name: /Portais de Vagas/i }).click();
    await page.getByRole("button", { name: /Analisar Vaga com IA/i }).click();

    await expect(titleInput).toHaveValue("");
    await expect(descriptionTextarea).toHaveValue("");
  });
});


test.describe("Workspace mobile", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 720 } });

  test("navega por toque, lê o currículo, filtra etapas e abre o dossiê", async ({ page }) => {
    await setupAuthenticatedRadarMocks(page);
    await page.goto("/");
    const assertPageFits = async () => {
      await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth
      )).toBeLessThanOrEqual(1);
    };

    const navigation = page.getByRole("navigation", { name: "Navegação principal" });
    const mobileResume = page.getByRole("article", { name: "Currículo em modo leitura" });
    await expect(mobileResume.getByRole("heading", { name: "Pessoa Teste" })).toBeVisible();
    await expect(page.locator("#resume-page-1")).toBeHidden();
    await expect(page.getByLabel("Layout do PDF")).toBeVisible();
    await page.getByLabel("Layout do PDF").selectOption("dev");
    await page.getByRole("button", { name: "Opções do currículo" }).tap();
    await expect(page.getByRole("heading", { name: "Visibilidade de Seções" })).toBeVisible();
    await page.getByRole("button", { name: "Opções do currículo" }).tap();
    await page.getByRole("button", { name: "Mais opções de exportação para ATS" }).tap();
    await expect(page.getByRole("button", { name: "Copiar Texto Limpo para ATS" })).toBeVisible();
    await assertPageFits();
    await page.getByRole("button", { name: "Mais opções de exportação para ATS" }).tap();

    await navigation.getByRole("button", { name: "Portais de Vagas" }).tap();
    const radar = page.getByTestId("daily-ai-jobs-radar");
    await expect(radar).toBeVisible();
    const radarCard = radar.getByTestId("radar-card-item-1");
    await expect(radarCard).toBeVisible();
    await assertPageFits();
    await radarCard.getByRole("button", { name: "Salvar no Kanban" }).tap();
    await expect(radarCard).toHaveCount(0);

    await navigation.getByRole("button", { name: "CRM Candidaturas" }).tap();
    await page.getByRole("combobox", { name: "Etapa", exact: true }).selectOption("rascunho");
    await expect(page.getByRole("heading", { name: "Rascunho", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Vaga encerrada", exact: true })).toBeHidden();
    await assertPageFits();
    await page.getByRole("button", { name: "Dicas & Vaga" }).tap();
    const dialog = page.getByRole("dialog", { name: "Dossiê de entrevista" });
    await dialog.getByRole("button", { name: "Gerar dossiê de entrevista" }).tap();
    await expect(dialog.getByText("Diagnóstico salvo da candidatura")).toBeVisible();
    await dialog.getByLabel("Seção do dossiê").selectOption("scripts");
    await expect(dialog.getByText('"Pitch"', { exact: true })).toBeVisible();
    await assertPageFits();
    await dialog.getByRole("button", { name: "Fechar Modal" }).tap();

    await page.getByRole("combobox", { name: /Etapa da candidatura/ }).selectOption("vaga_encerrada");
    await page.getByRole("combobox", { name: "Etapa", exact: true }).selectOption("vaga_encerrada");
    await expect(page.getByRole("heading", { name: "Engenheiro de IA Sênior", exact: true })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await navigation.getByRole("button", { name: "Analisar Vaga com IA" }).tap();
    await page.getByPlaceholder(/Cole aqui os requisitos/).fill("Descrição para análise pelo celular");
    await expect(page.getByRole("button", { name: "Analisar Vaga e Calcular Match" })).toBeEnabled();
    await assertPageFits();

    const more = navigation.getByRole("button", { name: "Mais", exact: true });
    for (const [tab, content] of [
      ["Dashboard", "Total de Candidaturas"],
      ["Editar Perfil Mestre", "Dados Pessoais"],
      ["Nova Habilidade", "Nova Habilidade"],
      ["Disparo Outlook", "Outlook"],
      ["Painel Supervisor", "Painel do Supervisor"],
    ]) {
      await more.tap();
      await navigation.getByRole("button", { name: tab, exact: true }).tap();
      await expect(page.getByRole("main").getByText(content, { exact: false }).first()).toBeVisible();
      await expect(more).toHaveAttribute("aria-expanded", "false");
      await assertPageFits();
    }
  });
});

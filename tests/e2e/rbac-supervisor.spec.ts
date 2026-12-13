import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { jobResumeTemplate } from "../../src/presentation/templates/jobResumeTemplate";

test("o layout Dev requer sinais de desenvolvimento no título", () => {
  expect(jobResumeTemplate("Pessoa Engenheira de Software Pleno")).toBe("dev");
  expect(jobResumeTemplate("Analista de Desenvolvimento de Sistemas Júnior")).toBe("dev");
  expect(jobResumeTemplate("Analista de Suporte Front-end", "moderno")).toBe("moderno");
  expect(jobResumeTemplate("Analista de Cloud Azure")).toBe("geometric");
  expect(jobResumeTemplate(undefined, "minimalista")).toBe("minimalista");
});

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
    // Fallback
  }

  return "sb-placeholder-auth-token";
}

function buildMockSession(userId: string, email: string) {
  const nowSec = Math.floor(Date.now() / 1000);
  const mockUser = {
    id: userId,
    aud: "authenticated",
    role: "authenticated",
    email,
    app_metadata: { provider: "email" },
    user_metadata: { full_name: "Teste RBAC" },
    created_at: "2026-12-02T10:00:00.000Z",
  };

  return {
    mockUser,
    mockSession: {
      access_token: "mock-access-token-rbac",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: nowSec + 3600,
      refresh_token: "mock-refresh-token-rbac",
      user: mockUser,
    },
  };
}

async function setupAuthSession(
  page: Page,
  options: {
    userId: string;
    email: string;
    role: "user" | "admin";
    isActive: boolean;
    mustChangePassword: boolean;
    usedToday?: number;
    dailyQuota?: number;
    masterFacts?: Array<Record<string, unknown>>;
  }
) {
  const { mockUser, mockSession } = buildMockSession(options.userId, options.email);
  const storageKey = resolveSupabaseStorageKey();

  await page.addInitScript(
    ({ key, session }) => {
      window.localStorage.setItem(key, JSON.stringify(session));
    },
    { key: storageKey, session: mockSession }
  );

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

  await page.route("**/rest/v1/profiles*", async (route) => {
    const isSingle = (route.request().headers()["accept"] || "").includes(
      "vnd.pgrst.object+json"
    );
    const row = {
      id: options.userId,
      full_name: "",
      is_active: options.isActive,
      must_change_password: options.mustChangePassword,
      daily_ai_quota: options.dailyQuota ?? 10,
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(isSingle ? row : [row]),
    });
  });

  await page.route("**/rest/v1/user_roles*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{ user_id: options.userId, role: options.role }]),
    });
  });

  await page.route("**/rest/v1/ai_daily_usage*", async (route) => {
    const isSingle = (route.request().headers()["accept"] || "").includes(
      "vnd.pgrst.object+json"
    );
    const row = {
      user_id: options.userId,
      used_count: options.usedToday ?? 0,
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(isSingle ? row : [row]),
    });
  });

  await page.route("**/rest/v1/master_facts*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(options.masterFacts ?? []),
    });
  });

  await page.route("**/rest/v1/job_applications*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });
}

test.describe("RBAC, Gates de Acesso e Painel do Supervisor", () => {
  test("Outlook anexa a versão salva e confirma apenas o aceite do Graph", async ({ page }) => {
    const userId = "outlook-supervisor";
    const personalInfo = {
      fullName: "Pessoa Candidata", targetRoleOrTags: "Analista", city: "Brasília",
      phone: "61 99999-0000", email: "candidato@example.com",
    };
    await setupAuthSession(page, {
      userId, email: personalInfo.email, role: "admin", isActive: true, mustChangePassword: false,
      masterFacts: [{ type: "personal_info", data: { personalInfo, summary: "Perfil Mestre" } }],
    });
    await page.route("**/rest/v1/job_applications*", (route) => route.fulfill({
      json: [{ id: "app-outlook", user_id: userId, job_id: "job", status: "rascunho",
        created_at: "2026-12-09T12:00:00Z", jobs: { title: "Pessoa Desenvolvedora Front-end Júnior" } }],
    }));
    let versionReads = 0;
    await page.route("**/rest/v1/resume_versions*", (route) => {
      versionReads++;
      expect(new URL(route.request().url()).searchParams.get("application_id")).toBe("eq.app-outlook");
      return route.fulfill({ json: { content: {
        personalInfo, summary: "Currículo específico de desenvolvimento.",
        experiences: [], skills: [], education: [], certifications: [], languages: [], projects: [],
      } } });
    });
    await page.route(/\/(@azure_msal-browser\.js|@azure\/msal-browser\/.*\/index\.mjs)(\?|$)/, (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: `export class PublicClientApplication {
          async initialize() {}
          async loginPopup() {
            return { accessToken: "mock-graph-token", expiresOn: new Date(Date.now() + 60000),
              account: { username: "candidato@example.com" } };
          }
        }`,
      }));
    let sends = 0;
    await page.route("https://graph.microsoft.com/v1.0/me/sendMail", async (route) => {
      sends++;
      const payload = route.request().postDataJSON();
      expect(payload.message.subject).toBe("Candidatura: Pessoa Desenvolvedora Front-end Júnior");
      expect(payload.message.attachments[0].name).toBe("cv-pessoa.candidata.pdf");
      const bytes = Buffer.from(payload.message.attachments[0].contentBytes, "base64");
      expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
      expect(bytes.toString("latin1")).toContain("(Layout Dev)");
      await route.fulfill({ status: sends === 1 ? 401 : 202, headers: { "access-control-allow-origin": "*" } });
    });
    await page.goto("/");
    await page.getByRole("button", { name: /CRM Candidaturas/ }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Baixar CV da Vaga" }).click();
    const pdf = await download;
    expect(pdf.suggestedFilename()).toBe("cv-pessoa.candidata.pdf");
    const pdfPath = await pdf.path();
    expect(pdfPath && fs.readFileSync(pdfPath, "latin1")).toContain("(Layout Dev)");

    await page.getByText("Disparo Outlook", { exact: true }).click();
    await page.getByLabel("Currículo a anexar").selectOption("app-outlook");
    await expect(page.getByText("Layout Dev", { exact: true })).toBeVisible();
    await page.getByLabel("Destinatário indicado na vaga").fill("rh@example.com");
    await page.getByRole("button", { name: "Conectar Outlook" }).click();
    const sendButton = page.getByRole("button", { name: "Enviar candidatura com anexo" });
    await sendButton.click();
    await expect(page.getByText(/Outlook recusou a autorização/)).toBeVisible();
    await expect(page.getByText(/aceitou o e-mail/)).toHaveCount(0);
    await sendButton.click();
    await expect(page.getByText(/aceitou o e-mail/)).toBeVisible();
    expect(versionReads).toBe(3);
    expect(sends).toBe(2);
  });

  test("1. Conta pendente (!isActive) é bloqueada no PendingApprovalGate", async ({ page }) => {
    await setupAuthSession(page, {
      userId: "user-pending",
      email: "pendente@teste.com",
      role: "user",
      isActive: false,
      mustChangePassword: false,
    });

    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Aguardando Validação do Supervisor" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Verificar novamente" })).toBeVisible();
  });

  test("2. Primeiro acesso com senha temporária exige troca em ForcePasswordChangeGate", async ({
    page,
  }) => {
    await setupAuthSession(page, {
      userId: "user-temp-pwd",
      email: "novo@teste.com",
      role: "user",
      isActive: true,
      mustChangePassword: true,
    });

    await page.goto("/");

    await expect(page.getByRole("heading", { name: "Defina sua Nova Senha" })).toBeVisible();
    await expect(page.getByLabel("Nova senha", { exact: true })).toBeVisible();
  });

  test("revalida após trocar senha mesmo com uma leitura anterior em andamento", async ({ page }) => {
    const userId = "user-changing-password";
    await setupAuthSession(page, {
      userId,
      email: "teste@example.invalid",
      role: "user",
      isActive: true,
      mustChangePassword: true,
    });

    let mustChange = true;
    let accessReads = 0;
    let staleReadStarted!: () => void;
    const staleRead = new Promise<void>(resolve => { staleReadStarted = resolve; });
    let releaseStale!: () => void;
    const staleResponse = new Promise<void>(resolve => { releaseStale = resolve; });
    await page.route("**/rest/v1/profiles*", async route => {
      const row = { id: userId, is_active: true, must_change_password: mustChange, daily_ai_quota: 10 };
      if (++accessReads === 2) {
        staleReadStarted();
        await staleResponse;
      }
      const single = route.request().headers().accept?.includes("object");
      await route.fulfill({ json: single ? row : [row] });
    });
    await page.route("**/rest/v1/rpc/clear_must_change_password", async route => {
      await staleRead;
      mustChange = false;
      await route.fulfill({ json: null });
    });

    await page.goto("/");
    await page.getByLabel("Nova senha", { exact: true }).fill("senha-de-teste");
    await page.getByLabel("Confirmar nova senha").fill("senha-de-teste");
    await page.getByRole("button", { name: "Confirmar e Acessar" }).click();
    await expect(page.getByText("Senha atualizada com sucesso!", { exact: false })).toBeVisible();
    releaseStale();
    await expect(page.getByRole("button", { name: "CRM Candidaturas" })).toBeVisible();
    expect(accessReads).toBe(3);
  });

  test("3. Usuário comum inicia zerado, sem abas restritas, com saldo IA e gate de perfil mínimo", async ({
    page,
  }) => {
    await setupAuthSession(page, {
      userId: "user-common",
      email: "amigo@teste.com",
      role: "user",
      isActive: true,
      mustChangePassword: false,
      usedToday: 2,
      dailyQuota: 10,
      masterFacts: [],
    });

    await page.goto("/");

    // Exibe saldo diário e oculta abas restritas ao supervisor
    await expect(page.getByText("IA Hoje: 2/10")).toBeVisible();
    await expect(page.getByRole("button", { name: "Portais de Vagas" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Disparo Outlook" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Painel Supervisor" })).toHaveCount(0);

    // Perfil zerado redireciona para edição sem dados hardcoded do Renato
    await expect(page.getByText("Renato de França Lima")).toHaveCount(0);

    // Ao navegar para Analisar Vaga com perfil incompleto, exibe checklist e bloqueia envio
    await page.getByRole("button", { name: "Analisar Vaga com IA" }).click();
    await expect(
      page.getByText(
        "Complete seu Perfil Mestre para liberar a análise de vagas e geração de currículo"
      )
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Analisar Vaga e Calcular Match" })
    ).toBeDisabled();
  });

  test("entrega o primeiro resultado com saldo da Edge sem reler acesso", async ({ page }) => {
    await setupAuthSession(page, {
      userId: "user-ai",
      email: "teste@example.invalid",
      role: "user",
      isActive: true,
      mustChangePassword: false,
      masterFacts: [
        { type: "personal_info", data: {
          summary: "Desenvolvimento de sistemas",
          personalInfo: {
            fullName: "Pessoa Teste", targetRoleOrTags: "Dev", city: "Brasília",
            phone: "6100000000", email: "teste@example.invalid",
          },
        } },
        { type: "experience", data: { id: "exp-1", company: "Teste", role: "Dev", period: "2024", activities: ["Desenvolvimento de sistemas"] } },
        { type: "education", data: { id: "edu-1", degree: "TI", institution: "Escola", status: "Concluído" } },
      ],
    });
    let accessRequests = 0;
    page.on("request", request => {
      if (/\/rest\/v1\/(profiles|user_roles|ai_daily_usage)\?/.test(request.url())) accessRequests++;
    });
    const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
    await page.route("**/functions/v1/analyze-job", async route => {
      const body = route.request().postDataJSON();
      expect(body.requestId).toMatch(/^[a-f0-9-]{36}$/i);
      await route.fulfill({
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Expose-Headers": "x-ai-quota",
          "x-ai-quota": `${date},1,10,9`,
        },
        json: {
          jobTitle: "Dev", technicalRequirements: [], softSkills: [], atsKeywords: [],
          desiredCertifications: [], differentials: [], matchedFacts: [], gaps: [],
          matchScores: { overall: 75, technical: 70, behavioral: 80 },
          recommendedHighlight: "Desenvolvimento",
        },
      });
    });

    await page.goto("/");
    await page.getByRole("button", { name: "Analisar Vaga com IA" }).click();
    await page.getByPlaceholder(/Cole aqui os requisitos/).fill("Vaga de desenvolvimento");
    await page.getByRole("button", { name: "Analisar Vaga e Calcular Match" }).click();
    await expect(page.getByRole("heading", { name: "Resultado do Match de Compatibilidade" })).toBeVisible();
    await expect(page.getByText("IA Hoje: 1/10")).toBeVisible();
    expect(accessRequests).toBe(3);
  });

  test("4. Edição no Perfil Mestre reflete dinamicamente no Visualizar Currículo", async ({
    page,
  }) => {
    await setupAuthSession(page, {
      userId: "user-editor",
      email: "maria@teste.com",
      role: "user",
      isActive: true,
      mustChangePassword: false,
      masterFacts: [
        {
          id: "f-1",
          user_id: "user-editor",
          type: "personal_info",
          position: 0,
          is_active: true,
          data: {
            personalInfo: {
              fullName: "Maria Oliveira",
              targetRoleOrTags: "DESENVOLVEDORA FULL STACK",
              city: "Curitiba, PR",
              phone: "(41) 99999-0000",
              email: "maria@teste.com",
            },
            summary: "Desenvolvedora com foco em TypeScript.",
            languages: [],
            additionalInfo: "",
          },
        },
      ],
    });

    await page.route("**/rest/v1/rpc/save_master_profile*", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: "null" });
    });

    await page.goto("/");

    // Perfil incompleto (sem experiência/formação) abre aba de edição; alterar nome e salvar
    const nameInput = page.locator('input[value="Maria Oliveira"]');
    await expect(nameInput).toBeVisible();
    await nameInput.fill("Maria Oliveira Silva");

    await page.getByRole("button", { name: /Salvar Perfil/i }).click();

    await expect(page.getByRole("heading", { name: "Maria Oliveira Silva" })).toBeVisible();
    await expect(page.getByText("Curitiba, PR | (41) 99999-0000 | maria@teste.com")).toBeVisible();
  });

  test("Layout Dev destaca projetos do Perfil Mestre e permite exportar o PDF", async ({ page }, testInfo) => {
    await setupAuthSession(page, {
      userId: "user-dev",
      email: "dev@example.com",
      role: "user",
      isActive: true,
      mustChangePassword: false,
      masterFacts: [
        {
          type: "personal_info",
          data: {
            personalInfo: {
              fullName: "A N A  S I L V A",
              targetRoleOrTags: "Desenvolvedora full-stack",
              city: "Curitiba, PR",
              phone: "41 99999-0000",
              email: "dev@example.com",
              github: "github.com/ana",
            },
            summary: "Desenvolvimento de aplicações web.",
            languages: ["Inglês intermediário"],
          },
        },
        ...Array.from({ length: 4 }, (_, index) => ({
          type: "project",
          data: {
            id: "project-" + index,
            name: "Projeto " + (index + 1),
            stack: "React e TypeScript",
            description: "Aplicação cadastrada no Perfil Mestre para acompanhar tarefas de equipe.",
            link: index === 0 ? "github.com/ana/projeto" : undefined,
          },
        })),
        {
          type: "experience",
          data: {
            id: "experience",
            company: "Empresa Exemplo",
            role: "Desenvolvedora",
            period: "2024 – Atual",
            activities: Array.from({ length: 32 }, (_, index) =>
              "Atividade " + (index + 1) + " em desenvolvimento de APIs e aplicações web."
            ),
          },
        },
        {
          type: "education",
          data: { id: "education", degree: "Ciência da Computação", institution: "Universidade Exemplo", status: "Concluído" },
        },
        {
          type: "certification",
          data: { id: "certification", name: "Certificação Exemplo", statusOrYear: "2025", category: "principal" },
        },
      ],
    });

    await page.goto("/");
    const dev = page.getByRole("button", { name: "Dev", exact: true });
    await dev.click();
    await expect(page.getByRole("heading", { name: /^Ana Silva$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Dev · Projetos em destaque" })).toHaveAttribute("aria-pressed", "true");
    const projects = page.getByRole("heading", { name: "PROJETOS EM DESTAQUE" });
    await expect(projects).toBeVisible();
    await expect(page.getByRole("link", { name: "GitHub", exact: true })).toHaveAttribute("href", "https://github.com/ana/projeto");
    await expect(page.getByRole("heading", { name: "Projeto 4", exact: true })).toBeVisible();
    await expect.poll(() => projects.evaluate((heading) => {
      const summary = [...document.querySelectorAll("h2")].find((item) => item.textContent === "RESUMO PROFISSIONAL");
      const experience = [...document.querySelectorAll("h2")].find((item) => item.textContent === "EXPERIÊNCIAS PROFISSIONAIS");
      return Boolean(summary && experience &&
        (summary.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        (heading.compareDocumentPosition(experience) & Node.DOCUMENT_POSITION_FOLLOWING));
    })).toBe(true);

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Baixar PDF Oficial" }).click();
    const pdf = await download;
    expect(pdf.suggestedFilename()).toBe("cv-ana.silva.pdf");
    await pdf.saveAs(testInfo.outputPath("curriculo-dev.pdf"));
    expect(await pdf.failure()).toBeNull();

    await page.getByRole("button", { name: /Clássico Geométrico Oficial/ }).click();
    await expect(projects).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "PROJETOS E PORTFÓLIO" })).toBeVisible();
  });

  test("5. Supervisor visualiza Painel Supervisor e lista de usuários com consumo e vagas", async ({
    page,
  }) => {
    await setupAuthSession(page, {
      userId: "sup-1",
      email: "supervisor@teste.com",
      role: "admin",
      isActive: true,
      mustChangePassword: false,
    });

    await page.route("**/functions/v1/supervisor-users*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          users: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              email: "amigo@teste.com",
              fullName: "Amigo Convidado",
              role: "user",
              isActive: true,
              mustChangePassword: false,
              dailyAiQuota: 10,
              usedToday: 4,
              sentApplicationsCount: 3,
              createdAt: "2026-12-02T10:00:00.000Z",
            },
          ],
        }),
      });
    });

    await page.goto("/");

    await page.getByRole("button", { name: "Painel Supervisor" }).click();

    await expect(page.getByRole("heading", { name: "Painel do Supervisor" })).toBeVisible();
    await expect(page.getByText("Amigo Convidado")).toBeVisible();
    await expect(page.getByText("4 / 10")).toBeVisible();
    await expect(page.getByRole("button", { name: "Novo Usuário" })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("button", { name: "Mais", exact: true })).toBeVisible();
    await expect(page.getByText("Amigo Convidado")).toBeVisible();
    await expect(page.getByText("4 / 10")).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { JobAnalysisSchema } from "../../supabase/functions/_shared/jobAnalysis.ts";
import { SkillAnalysisSchema } from "../../supabase/functions/_shared/skillAnalysis.ts";

const ref = "ddmvdkvvbeskxppqaelt";
const url = "https://" + ref + ".supabase.co";
const dir = new URL("./evidencia/", import.meta.url);
await mkdir(dir, { recursive: true });
let credentialJson = "";
for await (const chunk of process.stdin) credentialJson += chunk;
const { keys } = JSON.parse(credentialJson);
credentialJson = "";
const anon = keys.find(key => key.name === "anon")?.api_key;
const service = keys.find(key => key.name === "service_role")?.api_key;
if (!anon || !service) throw new Error("Chaves de execução ausentes");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, service, options);
const client = createClient(url, anon, options);
const email = "cvcerto-benchmark-" + randomUUID() + "@example.com";
const password = randomUUID() + "7aZ!";
const titles = ["Desenvolvimento TypeScript", "Integração de APIs", "Suporte de sistemas", "Qualidade de software", "Dados operacionais", "Automação de processos", "Desenvolvimento web", "Observabilidade de aplicações"];
const masterProfile = {
  personalInfo: { fullName: "Perfil Sintético", targetRoleOrTags: "Desenvolvimento e integração de sistemas", city: "São Paulo", phone: "00000000000", email: "perfil-sintetico@example.com" },
  summary: "Dois anos de experiência com TypeScript, integração de APIs REST, consultas PostgreSQL e testes automatizados. Acompanha erros em produção e documenta incidentes. Inglês intermediário.",
  experiences: [{ id: "205aef8f-eeed-4397-88d0-beebd8e76467", company: "Empresa fictícia A", role: "Analista de sistemas", period: "2024–2026", activities: ["Implementou testes Playwright para formulários", "Ajustou integrações TypeScript com APIs REST", "Documentou consultas PostgreSQL e incidentes"] }],
  education: [{ id: "f23faa22-5837-4751-bd2e-5cb01e19a4ff", degree: "Análise de Sistemas", institution: "Instituição fictícia A", status: "Concluído" }],
  certifications: [], skills: [{ id: "8a50309f-4a50-4ce3-93dd-b67b03552a10", categoryName: "Ferramentas", skills: ["TypeScript", "Playwright", "PostgreSQL", "Git"] }],
  projects: [], languages: ["Inglês intermediário"],
};
const workloads = Array.from({length: 32}, (_, index) => ({
  jobTitle: titles[index % titles.length],
  companyName: "Empresa sintética " + (1 + index),
  jobDescription: "Vaga sintética para " + titles[index % titles.length] + ". Atividades: manter uma aplicação web, integrar APIs REST, analisar erros e documentar decisões. Requisitos: TypeScript, Git, SQL, colaboração com produto e escrita técnica. Diferenciais: React, Playwright, melhoria de desempenho e comunicação com clientes. Contrato CLT, trabalho remoto. Nível " + ["júnior", "pleno", "sênior", "pleno"][Math.floor(index / 8)] + ".",
  masterProfile,
}));
function summarize(rows) {
  const valid = rows.filter(row => row.valid).map(row => row.ms).sort((a,b) => a-b);
  const q = p => valid[Math.ceil(p * valid.length) - 1] ?? null;
  return { count: rows.length, valid: valid.length, p50: q(.5), p95: q(.95), errors: rows.length - valid.length,
    regions: [...new Set(rows.map(row => row.region))] };
}

let userId;
try {
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true,
    user_metadata: { full_name: "Benchmark temporário", created_by_supervisor: true, must_change_password: false, daily_ai_quota: 80 } });
  if (created.error) throw new Error("Criação de identidade de ensaio: " + created.error.code + " " + created.error.message);
  userId = created.data.user.id;
  await writeFile(new URL("identidade.local", dir), userId);
  const status = await admin.from("profiles").select("is_active,daily_ai_quota").eq("id", userId).single();
  if (status.error || !status.data.is_active || status.data.daily_ai_quota < 70) throw new Error("Estado da identidade de ensaio inválido");
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error) throw new Error("Autenticação de ensaio: " + session.error.code);
  const headers = { apikey: anon, Authorization: "Bearer " + session.data.session.access_token,
    "x-region": "sa-east-1", "Content-Type": "application/json" };

  async function invoke(slug, input, schema) {
    const requestId = randomUUID();
    const start = performance.now();
    try {
      const response = await fetch(url + "/functions/v1/" + slug, {
        method: "POST", headers, body: JSON.stringify({ ...input, requestId }), signal: AbortSignal.timeout(120000),
      });
      const body = await response.json().catch(() => null);
      const valid = response.ok && schema.safeParse(body).success;
      return { requestId, status: response.status, ms: Math.round(performance.now() - start), valid,
        region: response.headers.get("x-sb-edge-region"), executionId: response.headers.get("x-deno-execution-id"),
        quotaHeader: response.headers.has("x-ai-quota"),
        errorCode: response.ok ? (valid ? null : "output-schema") : (body?.code ?? "http-error") };
    } catch (error) {
      return { requestId, status: 0, valid: false, ms: Math.round(performance.now() - start), errorCode: error.name };
    }
  }
  async function phase(name, baselineRows = null) {
    const rows = [];
    const warmups = await Promise.all(workloads.slice(0, 2).map(input => invoke("analyze-job", input, JobAnalysisSchema)));
    console.log(JSON.stringify({ phase: name, warmups }));
    if (!warmups.some(row => row.valid)) {
      const result = { phase: name, warmups, rows, summary: summarize(rows), blockedByWarmup: true };
      await writeFile(new URL(name + ".json", dir), JSON.stringify(result, null, 2));
      return result.summary;
    }
    let nextWave = performance.now();
    for (let i = 0; i < workloads.length; i += 2) {
      if (baselineRows) {
        await sleep(Math.max(0, nextWave - performance.now()));
        nextWave = performance.now() + Math.max(...baselineRows.slice(i, i + 2).map(row => row.ms)) + 100;
      }
      const pair = await Promise.all(workloads.slice(i, i + 2).map(input => invoke("analyze-job", input, JobAnalysisSchema)));
      rows.push(...pair);
      console.log(JSON.stringify({ phase: name, progress: rows.length, latest: pair.map(row => [row.status, row.ms, row.valid]) }));
    }
    const summary = summarize(rows);
    await writeFile(new URL(name + ".json", dir), JSON.stringify({ phase: name, warmups, rows, summary }, null, 2));
    console.log(JSON.stringify({ phase: name, summary }));
    return summary;
  }
  if (process.argv.includes("--replay-baseline-pace")) {
    const { rows } = JSON.parse(await readFile(new URL("baseline.json", dir), "utf8"));
    if (rows.length !== workloads.length) throw new Error("Linha de base incompleta");
    await phase("after-paced", rows);
  } else {
    await phase("baseline");
    const until = Date.now() + 15 * 60_000;
    let decision = "";
    while (Date.now() < until && !decision) {
      decision = (await readFile(new URL("prosseguir.local", dir), "utf8").catch(() => "")).trim();
      if (!decision) await sleep(2500);
    }
    if (decision === "deployed") {
      await phase("after");
      const skill = await invoke("analyze-skill", { textDescription: "Curso sintético de Git. Pratiquei commits, branches e resolução de conflitos em repositório de testes.", currentMasterProfile: masterProfile }, SkillAnalysisSchema);
      const radar = await invoke("daily-ai-jobs-radar", { mode: "auto" }, {safeParse: () => ({success:false})});
      const smoke = { skill, radar, radarExpectedStatus: 403 };
      await writeFile(new URL("smoke.json", dir), JSON.stringify(smoke, null, 2));
      console.log(JSON.stringify({ smoke }));
    }
  }
} finally {
  if (userId) {
    const removed = await admin.auth.admin.deleteUser(userId);
    if (removed.error) throw new Error("Limpeza da identidade de ensaio: " + removed.error.code);
    console.log("Identidade temporária de benchmark removida.");
  }
}

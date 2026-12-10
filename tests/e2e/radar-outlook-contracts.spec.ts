import { expect, test } from "@playwright/test";
import { buildRadarSearch } from "../../supabase/functions/daily-ai-jobs-radar/radarSearch";
import { classifyWorkModel, detectBrasiliaDf } from "../../supabase/functions/daily-ai-jobs-radar/filters/deterministicFilter";
import { sendGraphResume } from "../../src/infrastructure/mail/OutlookGraphMailService";

test("usa o objetivo profissional e ordena títulos antes do limite do Radar", () => {
  const build = (role: string) => buildRadarSearch([
    { type: "personal_info", data: { personalInfo: { targetRoleOrTags: role, email: "private@example.com" } } },
    { type: "experience", data: { role, activities: ["Atendimento e resolução de incidentes"] } },
  ]);
  const support = build("Analista de Suporte");
  expect(support.queries).not.toEqual(build("Engenheiro de Dados").queries);
  expect(JSON.stringify(support.facts)).not.toContain("private@example.com");
  const unrelated = Array.from({ length: 12 }, () => ({ title: "Enfermeiro", summarySnippet: "" }));
  const relevant = { title: "Analista de Suporte N2", summarySnippet: "" };
  expect(support.selectBatch([...unrelated, relevant], 12)).toContain(relevant);
  expect(buildRadarSearch([{ type: "personal_info", data: {} }]).queries).toEqual([]);
});

test("envia os bytes do PDF e só considera 202 como aceitação", async () => {
  const attachment = btoa("%PDF-1.4");
  for (const status of [202, 200, 401, 429, 503]) {
    const send = sendGraphResume("delegated-token", {
      toEmail: "rh@example.com", subject: "Candidatura", body: "Currículo em anexo",
      fileName: "curriculo.pdf", pdfBase64: attachment,
    }, async (_url, init) => {
      const payload = JSON.parse(String(init?.body));
      expect(payload.message.attachments[0]).toMatchObject({ name: "curriculo.pdf", contentBytes: attachment });
      return new Response(null, { status });
    });
    if (status === 202) await expect(send).resolves.toBeUndefined();
    else await expect(send).rejects.toThrow();
  }
});

test("reserva espaço para desenvolvimento, cloud e suporte", () => {
  const search = buildRadarSearch([
    { type: "personal_info", data: { personalInfo: { targetRoleOrTags: "Analista de Suporte | Microsoft 365" } } },
    { type: "project", data: { name: "Portfólio", stack: "React e Next.js" } },
    { type: "certification", data: { name: "Azure Fundamentals" } },
  ]);
  expect(search.queries).toEqual(expect.arrayContaining([
    expect.stringMatching(/react/), expect.stringMatching(/azure/), expect.stringMatching(/suporte/),
  ]));
  expect(search.requestedTracks).toHaveLength(3);
  const sample = [
    ...Array.from({ length: 8 }, (_, index) => ({ title: `Analista de Suporte ${index}`, summarySnippet: "Microsoft 365" })),
    { title: "Pessoa Desenvolvedora Front-end Júnior", summarySnippet: "React" },
    { title: "Analista Cloud Azure Pleno", summarySnippet: "Azure" },
  ];
  expect(search.selectBatch(sample, 6).map(({ title }) => title)).toEqual(expect.arrayContaining([
    sample[8].title, sample[9].title,
  ]));
});

test("distingue modalidade de atividade remota e exige localização explícita", () => {
  expect(classifyWorkModel("Fortaleza, CE", "Analista de Suporte", "Atendimento remoto da DTI e visitas locais.")).toBeNull();
  expect(classifyWorkModel("São Paulo, SP", "Assistente de TI", "Prestar atendimento presencial, por telefone e acesso remoto.")).toBeNull();
  expect(classifyWorkModel("Brasil", "Desenvolvedor React Pleno", "Modalidade: 100% remoto.")).toBe("remoto");
  expect(classifyWorkModel("São Paulo", "Desenvolvedor Remoto", "Regime híbrido.")).toBe("hibrido");
  expect(classifyWorkModel("Brasil", "Analista de infraestrutura", "Modelo de trabalho: não remoto.")).toBeNull();
  expect(detectBrasiliaDf("Guarulhos, São Paulo", "Analista de suporte", "Equipe nacional com clientes em Brasília.")).toBe(false);
  expect(detectBrasiliaDf("Salvador, Bahia", "Analista de Suporte", "Oportunidade para Analista de Suporte de TI - Brasília/DF.")).toBe(true);
});

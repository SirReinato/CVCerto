import { expect, test } from "@playwright/test";
import { buildRadarSearch } from "../../supabase/functions/daily-ai-jobs-radar/radarSearch";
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
  expect([...unrelated, relevant].sort(support.compare).slice(0, 12)).toContain(relevant);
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

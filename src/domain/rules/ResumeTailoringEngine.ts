import type { ResumeData } from "../entities/Resume";
import type { JobAnalysis } from "../entities/JobAnalysis";
import { FactAntiHallucinationValidator, type ValidationReport } from "../rules/FactAntiHallucinationValidator";

export interface TailoredResumeResult {
  tailoredResume: ResumeData;
  validationReport: ValidationReport;
  atsOptimizationSummary: string;
}

type DevTrack = "front" | "back" | "full";

const DEV_TRACK_PROFILES: Record<
  DevTrack,
  { targetRole: string; summary: string; optimizationSummary: string }
> = {
  front: {
    targetRole:
      "DESENVOLVEDOR FRONT-END | REACT | TYPESCRIPT | NEXT.JS | APIS REST",
    summary:
      "Profissional com sólida formação em Análise e Desenvolvimento de Sistemas e especialização em IA/Machine Learning. Experiência prática na criação de interfaces modernas, reutilizáveis e responsivas utilizando React, TypeScript, Next.js e integração de APIs REST. Vivência em troubleshooting, versionamento com Git e ambiente corporativo, unindo agilidade de entrega à estabilidade de sistemas.",
    optimizationSummary:
      "Currículo adaptado para Front-End: destacadas atividades em React, interfaces, APIs e Git.",
  },
  back: {
    targetRole:
      "DESENVOLVEDOR BACK-END | NODE.JS | TYPESCRIPT | APIS REST | SQL",
    summary:
      "Profissional com sólida formação em Análise e Desenvolvimento de Sistemas, formação Full Stack (SENAI) e especialização em IA/Machine Learning. Experiência prática no desenvolvimento e integração de APIs REST, modelagem e consultas em bancos de dados relacionais (SQL/MySQL/SQLite), regras de negócio, automação de processos e testes. Vivência em troubleshooting, versionamento com Git e ambiente corporativo, unindo agilidade de entrega à estabilidade e segurança de sistemas.",
    optimizationSummary:
      "Currículo adaptado para Back-End: destacadas atividades em APIs REST, bancos de dados SQL, integrações e Git.",
  },
  full: {
    targetRole:
      "DESENVOLVEDOR FULL-STACK | TYPESCRIPT | REACT | NODE.JS | APIS REST | SQL",
    summary:
      "Profissional com sólida formação em Análise e Desenvolvimento de Sistemas, formação Full Stack (SENAI) e especialização em IA/Machine Learning. Experiência prática no desenvolvimento de interfaces modernas com React, TypeScript e Next.js, bem como na construção e integração de APIs REST e manipulação de bancos de dados relacionais (SQL/MySQL/SQLite). Vivência em troubleshooting, versionamento com Git e ambiente corporativo, unindo agilidade de entrega à estabilidade de sistemas.",
    optimizationSummary:
      "Currículo adaptado para Full-Stack: destacadas atividades em Front-End, Back-End, APIs REST, SQL e Git.",
  },
};

function normalizeForMatch(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function detectDevTrack(analysis: JobAnalysis): DevTrack {
  const title = normalizeForMatch(analysis.jobTitle ?? "");

  if (/\bfull[\s-]?stack\b|\bfullstack\b/.test(title)) {
    return "full";
  }

  const titleHasFront = /\bfront[\s-]?end\b|\bfrontend\b/.test(title);
  const titleHasBack = /\bback[\s-]?end\b|\bbackend\b/.test(title);

  if (titleHasFront && titleHasBack) return "full";
  if (titleHasBack) return "back";
  if (titleHasFront) return "front";

  const details = normalizeForMatch(
    [...analysis.technicalRequirements, ...analysis.atsKeywords].join(" ")
  );

  if (/\bfull[\s-]?stack\b|\bfullstack\b/.test(details)) {
    return "full";
  }

  const hasFrontSignals =
    /\b(front[\s-]?end|frontend|react|next\.?js|nextjs|vue|angular|tailwind|styled-components|html|css|interface)\b/.test(
      details
    );
  const hasBackSignals =
    /\b(back[\s-]?end|backend|node\.?js|nodejs|express|nestjs|api rest|apis rest|rest api|sql|mysql|postgres|postgresql|sqlite|banco de dados|java|spring|python|django|fastapi|c#|\.net|php|laravel|golang|ruby|microsservicos|microservices)\b/.test(
      details
    );

  if (hasFrontSignals && hasBackSignals) return "full";
  if (hasBackSignals) return "back";
  if (hasFrontSignals) return "front";

  return "full";
}

/**
 * Motor de adaptação inteligente de currículos.
 * Reorganiza, prioriza e reescreve ênfases de acordo com os termos ATS da vaga analisada,
 * preservando com exatidão a integridade de todas as experiências reais de Renato.
 */
export const ResumeTailoringEngine = {
  generate(master: ResumeData, analysis: JobAnalysis): TailoredResumeResult {
    // 1. Identifica se a vaga tem foco maior em Desenvolvimento ou em Suporte/Infra
    const normalizedTitle = normalizeForMatch(analysis.jobTitle ?? "");
    const isSupportTitle =
      /\b(suporte|support|help[\s-]?desk|service desk|atendimento)\b/.test(
        normalizedTitle
      );
    const isDevTitle =
      /\b(desenvolvedor(?:a|es|as)?|developer|programador(?:a|es|as)?|engenheir[oa] de software|software (?:engineer|development engineer)|analista de desenvolvimento de (?:software|sistemas)|front[\s-]?end|frontend|back[\s-]?end|backend|full[\s-]?stack|fullstack)\b/.test(
        normalizedTitle
      );
    const isDevRequirements =
      !isSupportTitle &&
      analysis.technicalRequirements.some((r) =>
        /react|next|node|typescript|javascript|front[\s-]?end|frontend|back[\s-]?end|backend|full[\s-]?stack|fullstack/i.test(
          r
        )
      );
    const isDevOriented = isDevTitle || isDevRequirements;
    const devTrack = isDevOriented ? detectDevTrack(analysis) : null;

    // 2. Ajuste fino do Subtítulo / Tags
    const isN3 = /n3|n-3|avançad|pleno|especialista/i.test(analysis.jobTitle);
    const tailoredTargetRole = devTrack
      ? DEV_TRACK_PROFILES[devTrack].targetRole
      : isN3
        ? "ANALISTA DE SUPORTE N3 / PLENO | MICROSOFT 365 | ACTIVE DIRECTORY | AZURE | ITIL"
        : "ANALISTA DE SUPORTE N2/N3 | MICROSOFT 365 | ACTIVE DIRECTORY | AZURE | ITIL";

    // 3. Ajuste do Resumo com ênfase nas palavras-chave ATS detectadas na vaga
    const tailoredSummary = devTrack
      ? DEV_TRACK_PROFILES[devTrack].summary
      : master.summary;

    // 4. Reordenação e priorização das atividades dentro das experiências reais
    // (Apenas reordena as atividades existentes para colocar no topo as que têm keywords da vaga)
    const tailoredExperiences = master.experiences.map((exp) => {
      const sortedActivities = [...exp.activities].sort((a, b) => {
        const aMatches = analysis.atsKeywords.filter((kw) =>
          a.toLowerCase().includes(kw.toLowerCase())
        ).length;
        const bMatches = analysis.atsKeywords.filter((kw) =>
          b.toLowerCase().includes(kw.toLowerCase())
        ).length;
        return bMatches - aMatches; // Coloca no topo as atividades mais relevantes para a vaga
      });

      return {
        ...exp,
        activities: sortedActivities,
      };
    });

    // 5. Priorização de Habilidades
    const tailoredSkills = [...master.skills].sort((a, b) => {
      const aMatches = analysis.atsKeywords.filter((kw) =>
        a.categoryName.toLowerCase().includes(kw.toLowerCase())
      ).length;
      const bMatches = analysis.atsKeywords.filter((kw) =>
        b.categoryName.toLowerCase().includes(kw.toLowerCase())
      ).length;
      return bMatches - aMatches;
    });

    const candidateResume: ResumeData = {
      ...master,
      personalInfo: {
        ...master.personalInfo,
        targetRoleOrTags: tailoredTargetRole,
      },
      summary: tailoredSummary,
      experiences: tailoredExperiences,
      skills: tailoredSkills,
    };

    // 6. Execução obrigatória do validador determinístico anti-invenção
    const validationReport = FactAntiHallucinationValidator.validate(candidateResume, master);

    return {
      tailoredResume: candidateResume,
      validationReport,
      atsOptimizationSummary: devTrack
        ? DEV_TRACK_PROFILES[devTrack].optimizationSummary
        : "Currículo adaptado para Infra/Suporte: priorizadas atividades em Microsoft 365, Active Directory e SLAs.",
    };
  },
};

import { normalizeText } from "./filters/deterministicFilter.ts";
import type { NormalizedCandidateJob } from "./adapters/JobSourceAdapter.ts";

interface MasterFactRow {
  type: string;
  data: Record<string, unknown>;
}

const careerTracks = [
  { id: "development", label: "Desenvolvimento júnior/pleno, front-end e full-stack", title: /\b(desenvolvedor[a]?|developer|front end|frontend|full stack|fullstack|programador[a]?|engenheir[oa] de software|software engineer)\b/ },
  { id: "cloud", label: "Azure/cloud júnior, suporte e operações cloud, e desenvolvimento inicial com serviços de IA no Azure", title: /\b(cloud|nuvem|azure|devops|sre)\b/ },
  { id: "support", label: "Suporte técnico, infraestrutura, Microsoft 365 e Active Directory", title: /\b(suporte|support|help desk|helpdesk|service desk|infraestrutura|infrastructure|microsoft 365|active directory)\b/ },
] as const;

const juniorTitle = /\b(junior|jr|trainee|nivel 1|n1)\b/;
const seniorTitle = /\b(senior|sr|lead|principal|staff|especialista|arquitet[oa]|coordenador[a]?|gerente)\b/;
const cloudSupportTitle = /\b(suporte|support|operacoes|operations|noc|monitoramento|tecnic[oa])\b/;
const azure = /\b(azure|az 900)\b/;
const azureServices = /\b(azure functions|azure monitor|azure container apps|cosmos db|azure service bus|azure event grid|azure key vault|application insights|log analytics)\b/;
const cloudResponsibilities = /\b(?:suporte|monitoramento|operacao|administracao|incidentes) (?:de |em |no |a |ao )?(?:cloud|nuvem|azure)\b/;
type RankableJob = Pick<NormalizedCandidateJob, "title" | "summarySnippet" | "seniority">;
type SourcedJob = RankableJob & Partial<Pick<NormalizedCandidateJob, "source">>;

function getTrack(title: string) {
  return careerTracks.find((track) => track.title.test(normalizeText(title)))?.id;
}

const professionalFields: Record<string, string[]> = {
  experience: ["role", "period", "activities"],
  education: ["degree", "status"],
  certification: ["name", "statusOrYear"],
  skill: ["categoryName", "skills"],
  project: ["name", "stack", "description"],
};

function clean(value: unknown): string {
  return typeof value === "string"
    ? value.replace(/https?:\/\/\S+|\S+@\S+|\+?\d[\d ().-]{7,}\d/g, " ").trim().slice(0, 500)
    : "";
}

export function buildRadarSearch(rows: MasterFactRow[]) {
  const targets = rows.flatMap(({ type, data }) => {
    if (type !== "personal_info") return [];
    const personal = data.personalInfo as { targetRoleOrTags?: unknown } | undefined;
    return clean(personal?.targetRoleOrTags).split(/[|;\n]/).map((value) => value.trim());
  });
  const facts = rows.flatMap(({ type, data }) => {
    const entries = (professionalFields[type] ?? []).flatMap((key) => {
      const raw = data[key];
      const value = Array.isArray(raw) ? raw.map(clean).filter(Boolean).slice(0, 20) : clean(raw);
      return value.length ? [[key, value]] : [];
    });
    return entries.length ? [{ type, data: Object.fromEntries(entries) }] : [];
  });
  const roles = rows.filter(({ type }) => type === "experience").map(({ data }) => clean(data.role));
  const specialties = rows.filter(({ type }) => type === "skill" || type === "project")
    .map(({ type, data }) => clean(type === "skill" ? data.categoryName : data.stack));
  const terms = [...new Set([...targets, ...roles, ...specialties].map(normalizeText))]
    .filter((term) => term.length >= 3);
  const explicitRoles = new Set([...targets, ...roles].map(normalizeText).filter(Boolean));
  const skills = rows.filter(({ type }) => type === "skill")
    .flatMap(({ data }) => Array.isArray(data.skills) ? data.skills.map(clean).map(normalizeText) : []);
  const professionalSignals = normalizeText(JSON.stringify(facts));
  const hasAzureSignal = azure.test(professionalSignals) || terms.some((term) => azure.test(term));
  const hasTechSignal = hasAzureSignal || terms.some(getTrack) ||
    /\b(react|javascript|typescript|cloud|helpdesk|microsoft 365|next js|full stack)\b/.test(professionalSignals);
  const frontend = /\breact\b/.test(professionalSignals) ? "react" : "front end";
  const cloudSearches = [
    { keywords: "cloud junior", remote: true },
    { keywords: "cloud support", remote: true },
    { keywords: "cloud", where: "Brasília" },
    ...(hasAzureSignal ? [
      { keywords: "suporte azure", remote: true },
      { keywords: "azure functions", remote: true },
      { keywords: "azure monitor", remote: true },
      { keywords: "azure", where: "Brasília" },
    ] : []),
  ].map((search) => ({ ...search, maxDaysOld: 30 }));
  const searchFilters = terms.length && hasTechSignal ? [
    { keywords: frontend, remote: true },
    { keywords: "desenvolvedor full stack", remote: true },
    { keywords: "desenvolvedor", where: "Brasília" },
    ...cloudSearches,
    { keywords: "analista suporte", remote: true },
    { keywords: "suporte", where: "Brasília" },
  ] : terms.slice(0, 3).map((term) => ({ keywords: term.split(" ").slice(0, 8).join(" ") }));
  const searches = [...new Map(searchFilters.map((search) => [JSON.stringify(search), search])).values()];
  const queries = searches.map(({ keywords }) => keywords);
  const matchingTerms = [...new Set([...terms, ...skills])].filter((term) => term.length >= 2);

  function score(job: RankableJob) {
    const title = ` ${normalizeText(job.title)} `;
    const description = ` ${normalizeText(job.summarySnippet)} `;
    return [...explicitRoles].reduce((sum, role) => sum + (title.includes(` ${role} `) ? 12 : 0), 0)
      + matchingTerms.reduce((sum, term) => sum + (title.includes(` ${term} `) ? 4 : description.includes(` ${term} `) ? 1 : 0), 0);
  }

  const compare = (a: Parameters<typeof score>[0], b: Parameters<typeof score>[0]) => score(b) - score(a);

  function cloudScore(job: Parameters<typeof score>[0]) {
    const title = normalizeText(job.title);
    const summary = normalizeText(job.summarySnippet);
    const minimumExperience = /\b(?:minimo(?: de)? )?([3-9]|[1-9][0-9]) anos? (?:de )?experiencia\b/.test(summary);
    return score(job) + (job.seniority === "junior" || juniorTitle.test(title) ? 16 : 0)
      + (cloudSupportTitle.test(title) ? 16 : 0)
      + (hasAzureSignal && azure.test(`${title} ${summary}`) ? 8 : 0)
      + (azureServices.test(summary) ? 4 : 0)
      - (minimumExperience ? 20 : 0);
  }

  function selectBatch<Job extends SourcedJob>(jobs: Job[], limit: number): Job[] {
    if (!hasTechSignal) return [...jobs].sort(compare).slice(0, limit);
    const buckets = new Map(careerTracks.map(({ id }) => [id, [] as Job[]]));
    for (const job of jobs) {
      const title = normalizeText(job.title);
      const summary = normalizeText(job.summarySnippet);
      const baseTrack = getTrack(title);
      const remoteSource = job.source === "himalayas" || job.source === "jobicy";
      if (remoteSource && /\b(manager|director|chief|head|vice president|principal|staff|lead|senior|sr)\b/.test(title)) continue;
      if (remoteSource && baseTrack === "support" &&
          !/\b(technical|infrastructure|application|software|ti|it|cloud|azure|microsoft 365|service desk|helpdesk|help desk)\b/.test(`${title} ${summary}`)) continue;
      const junior = job.seniority === "junior" || juniorTitle.test(title);
      const operationalAzure = /\bazure\b/.test(summary.replace(/\bazure devops\b/g, ""));
      const cloudSupport = baseTrack === "support" && (cloudResponsibilities.test(summary)
        || azureServices.test(summary) || (junior && operationalAzure));
      const azureDevelopment = baseTrack === "development" && junior && azureServices.test(summary);
      const track = cloudSupport || azureDevelopment ? "cloud" : baseTrack;
      if (!track) continue;
      if (track !== "support" && seniorTitle.test(title)) continue;
      if (track === "cloud" && !junior && !cloudSupportTitle.test(title) && !cloudSupport) continue;
      buckets.get(track)?.push(job);
    }
    const perTrack = Math.floor(limit / careerTracks.length);
    const ranked = [...buckets.entries()].map(([track, bucket]) =>
      bucket.sort(track === "cloud" ? (a, b) => cloudScore(b) - cloudScore(a) : compare));
    const guaranteed = ranked.flatMap((bucket) => bucket.slice(0, perTrack));
    const remaining = ranked.flatMap((bucket) => bucket.slice(perTrack)).sort(compare);
    return [...guaranteed, ...remaining].slice(0, limit);
  }

  const requestedTracks = hasTechSignal ? careerTracks.map(({ label }) => label) : [];
  const remoteKeywords = hasTechSignal
    ? ["developer", ...(frontend === "react" ? ["react"] : []), ...(hasAzureSignal ? ["azure"] : []), "cloud", "technical support"]
    : queries.filter((term) => term.length <= 50);
  return { queries, searches, remoteKeywords, facts, targets: targets.filter(Boolean), requestedTracks, selectBatch };
}

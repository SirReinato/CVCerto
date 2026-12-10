import { normalizeText } from "./filters/deterministicFilter.ts";

interface MasterFactRow {
  type: string;
  data: Record<string, unknown>;
}

const careerTracks = [
  { id: "development", label: "Desenvolvimento júnior/pleno, front-end e full-stack", title: /\b(desenvolvedor[a]?|developer|front end|frontend|full stack|fullstack|programador[a]?|engenheir[oa] de software)\b/ },
  { id: "cloud", label: "Azure e cloud, incluindo funções operacionais e de suporte", title: /\b(cloud|nuvem|azure|devops|sre)\b/ },
  { id: "support", label: "Suporte técnico, infraestrutura, Microsoft 365 e Active Directory", title: /\b(suporte|help desk|helpdesk|service desk|infraestrutura|microsoft 365|active directory)\b/ },
] as const;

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
  const hasTechSignal = terms.some(getTrack) ||
    /\b(react|javascript|typescript|azure|cloud|helpdesk|microsoft 365|next js|full stack)\b/.test(professionalSignals);
  const frontend = /\breact\b/.test(professionalSignals) ? "react" : "front end";
  const cloud = /\bazure\b/.test(professionalSignals) ? "azure" : "cloud";
  const searchFilters = terms.length && hasTechSignal ? [
    { keywords: frontend, remote: true },
    { keywords: "desenvolvedor full stack", remote: true },
    { keywords: "desenvolvedor", where: "Brasília" },
    { keywords: cloud, remote: true },
    { keywords: "cloud", remote: true },
    { keywords: "cloud", where: "Brasília" },
    { keywords: cloud, where: "Brasília" },
    { keywords: "analista suporte", remote: true },
    { keywords: "suporte", where: "Brasília" },
  ] : terms.slice(0, 3).map((term) => ({ keywords: term.split(" ").slice(0, 8).join(" ") }));
  const searches = [...new Map(searchFilters.map((search) => [JSON.stringify(search), search])).values()];
  const queries = searches.map(({ keywords }) => keywords);
  const matchingTerms = [...new Set([...terms, ...skills])].filter((term) => term.length >= 2);

  function score(job: { title: string; summarySnippet: string }) {
    const title = ` ${normalizeText(job.title)} `;
    const description = ` ${normalizeText(job.summarySnippet)} `;
    return [...explicitRoles].reduce((sum, role) => sum + (title.includes(` ${role} `) ? 12 : 0), 0)
      + matchingTerms.reduce((sum, term) => sum + (title.includes(` ${term} `) ? 4 : description.includes(` ${term} `) ? 1 : 0), 0);
  }

  const compare = (a: Parameters<typeof score>[0], b: Parameters<typeof score>[0]) => score(b) - score(a);

  function selectBatch<Job extends Parameters<typeof score>[0]>(jobs: Job[], limit: number): Job[] {
    if (!hasTechSignal) return [...jobs].sort(compare).slice(0, limit);
    const buckets = new Map(careerTracks.map(({ id }) => [id, [] as Job[]]));
    for (const job of jobs) {
      const title = normalizeText(job.title);
      const baseTrack = getTrack(title);
      const track = baseTrack === "support" && /\b(azure|cloud|nuvem)\b/.test(normalizeText(job.summarySnippet))
        ? "cloud" : baseTrack;
      if (!track) continue;
      if (track !== "support" && /\b(senior|sr|lead|principal|staff|especialista|arquitet[oa])\b/.test(title)) continue;
      buckets.get(track)?.push(job);
    }
    const perTrack = Math.floor(limit / careerTracks.length);
    const ranked = [...buckets.values()].map((bucket) => bucket.sort(compare));
    const guaranteed = ranked.flatMap((bucket) => bucket.slice(0, perTrack));
    const remaining = ranked.flatMap((bucket) => bucket.slice(perTrack)).sort(compare);
    return [...guaranteed, ...remaining].slice(0, limit);
  }

  const requestedTracks = hasTechSignal ? careerTracks.map(({ label }) => label) : [];
  return { queries, searches, facts, targets: targets.filter(Boolean), requestedTracks, selectBatch };
}

import { normalizeText } from "./filters/deterministicFilter.ts";

interface MasterFactRow {
  type: string;
  data: Record<string, unknown>;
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
  const queries = terms.slice(0, 3).map((term) => term.split(" ").slice(0, 8).join(" "));
  const explicitRoles = new Set([...targets, ...roles].map(normalizeText).filter(Boolean));
  const skills = rows.filter(({ type }) => type === "skill")
    .flatMap(({ data }) => Array.isArray(data.skills) ? data.skills.map(clean).map(normalizeText) : []);

  function score(job: { title: string; summarySnippet: string }) {
    const title = ` ${normalizeText(job.title)} `;
    const description = ` ${normalizeText(job.summarySnippet)} `;
    return [...explicitRoles].reduce((sum, role) => sum + (title.includes(` ${role} `) ? 12 : 0), 0)
      + [...new Set([...terms, ...skills])].filter((term) => term.length >= 2)
        .reduce((sum, term) => sum + (title.includes(` ${term} `) ? 4 : description.includes(` ${term} `) ? 1 : 0), 0);
  }

  return { queries, facts, targets: targets.filter(Boolean), compare: (a: Parameters<typeof score>[0], b: Parameters<typeof score>[0]) => score(b) - score(a) };
}

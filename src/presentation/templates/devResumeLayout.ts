import type { ResumeData } from "../../domain/entities/Resume";
import { isSafeHttpUrl } from "../../shared/utils/popupLauncher";

export const devColors = {
  ink: "#0f172a",
  body: "#334155",
  accent: "#006da5",
  marker: "#0085c8",
  rule: "#c3d1e0",
  card: "#f4f7fa",
};

export function formatDevName(name: string): string {
  // O formato legado usa um espaço entre letras e dois entre palavras.
  const words = name.trim().normalize("NFC").split(/[ \t]{2,}/);
  const usesSpacedLetters =
    words.length > 1 && words.every((word) => /^\p{L}(?:[ \t]\p{L})*$/u.test(word));

  return usesSpacedLetters ? words.map((word) => word.replace(/[ \t]/g, "")).join(" ") : name;
}

function httpLink(value?: string) {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  const url = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : "https://" + trimmed;
  return isSafeHttpUrl(url) ? new URL(url).href : undefined;
}

export function devProjectLink(value?: string) {
  const href = httpLink(value);
  if (!href) return undefined;
  return { href, label: new URL(href).hostname === "github.com" ? "GitHub" : "Ver projeto" };
}

export function devContacts({ city, phone, email, age, linkedin, github }: ResumeData["personalInfo"]) {
  return [
    { label: city },
    { label: phone },
    { label: email, href: email ? "mailto:" + encodeURI(email) : undefined },
    { label: age },
    { label: linkedin?.trim().replace(/^https?:\/\//i, ""), href: httpLink(linkedin) },
    { label: github?.trim().replace(/^https?:\/\//i, ""), href: httpLink(github) },
  ].filter(({ label }) => label?.trim());
}

export function getVisibleDevResume(
  data: ResumeData,
  sections: Partial<Record<"summary" | "projects" | "experiences" | "education" | "certifications" | "skills" | "languages", boolean>>
): ResumeData {
  return {
    ...data,
    summary: sections.summary === false ? "" : data.summary,
    projects: sections.projects === false ? [] : data.projects,
    experiences: sections.experiences === false ? [] : data.experiences,
    education: sections.education === false ? [] : data.education,
    certifications: sections.certifications === false ? [] : data.certifications,
    skills: sections.skills === false ? [] : data.skills,
    languages: sections.languages === false ? [] : data.languages,
  };
}

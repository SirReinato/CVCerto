import type { ResumeTemplateType } from "./ResumePDFTemplate";

export function jobResumeTemplate(
  jobTitle: string | undefined,
  fallback: ResumeTemplateType = "geometric",
): ResumeTemplateType {
  const title = (jobTitle ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const developerRole = /\b(desenvolvedor(?:a|es|as)?|developer|programador(?:a|es|as)?|engenheir[oa] de software|software (?:engineer|development engineer)|analista de desenvolvimento de (?:software|sistemas))\b/;
  const devSpecialty = /\b(front[\s-]?end|back[\s-]?end|full[\s-]?stack|dev|swe)\b/;
  const supportRole = /\b(suporte|support|help[\s-]?desk|service desk|atendimento)\b/;

  return developerRole.test(title) || (devSpecialty.test(title) && !supportRole.test(title))
    ? "dev"
    : fallback;
}

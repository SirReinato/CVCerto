import { z } from "zod";

export const SkillAnalysisSchema = z.object({
  type: z.enum(["certification", "course", "skill", "project"]),
  typeLabel: z.string(),
  title: z.string(),
  issuerOrInstitution: z.string(),
  dateOrYear: z.string(),
  workload: z.string().optional(),
  skillsGained: z.array(z.string()),
  suggestedCategoryName: z.string(),
  careerImpact: z.string(),
  interviewTalkingPoints: z.string(),
  suggestedResumeText: z.string(),
  atsKeywords: z.array(z.string()),
});

export type StructuredSkillResult = z.infer<typeof SkillAnalysisSchema>;

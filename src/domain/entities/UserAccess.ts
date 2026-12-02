import { z } from "zod";
import type { AppRole } from "../../shared/types/database.types";

export type { AppRole };

export interface AiQuotaStatus {
  usedToday: number;
  dailyLimit: number;
  remaining: number;
  isUnlimited: boolean;
}

export interface UserAccessProfile {
  role: AppRole;
  isSupervisor: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  dailyAiQuota: number;
  aiQuota: AiQuotaStatus;
}

export const SupervisorUserItemSchema = z.object({
  id: z.string().uuid(),
  email: z.string(),
  fullName: z.string(),
  role: z.enum(["user", "admin"]),
  isActive: z.boolean(),
  mustChangePassword: z.boolean(),
  dailyAiQuota: z.number().int().min(0),
  usedToday: z.number().int().min(0),
  sentApplicationsCount: z.number().int().min(0),
  createdAt: z.string(),
});

export const SupervisorUsersListResponseSchema = z.object({
  users: z.array(SupervisorUserItemSchema),
});

export type SupervisorUserItem = z.infer<typeof SupervisorUserItemSchema>;

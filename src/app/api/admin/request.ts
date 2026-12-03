/**
 * admin 域请求(入参)wire 契约单一真源:agent 创建与部分更新;
 * 校验规则在 src/validation/admin。
 */
import { z } from "zod";

import {
  ADMIN_AGENT_NAME_MAX,
  ADMIN_AGENT_SYSTEM_PROMPT_MAX,
} from "@/validation/admin";

export const adminAgentCreateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.nameRequired")
    .max(ADMIN_AGENT_NAME_MAX, "admin.error.nameTooLong"),
  systemPrompt: z
    .string()
    .min(1, "admin.error.promptRequired")
    .max(ADMIN_AGENT_SYSTEM_PROMPT_MAX, "admin.error.promptTooLong"),
});

export type AdminAgentCreateInput = z.infer<typeof adminAgentCreateSchema>;

export const adminAgentUpdateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.nameRequired")
    .max(ADMIN_AGENT_NAME_MAX, "admin.error.nameTooLong")
    .optional(),
  systemPrompt: z
    .string()
    .min(1, "admin.error.promptRequired")
    .max(ADMIN_AGENT_SYSTEM_PROMPT_MAX, "admin.error.promptTooLong")
    .optional(),
});

export type AdminAgentUpdateInput = z.infer<typeof adminAgentUpdateSchema>;

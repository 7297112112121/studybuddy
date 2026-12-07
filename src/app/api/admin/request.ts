/**
 * admin 域请求(入参)wire 契约单一真源:agent 创建与部分更新(含框架
 * 配置 chatConfig 三组全量/分组提交);校验规则在 src/validation/admin,
 * 界限为框架 pydantic 约束镜像与已确认业务界限,交叉约束以 refine 表达。
 */
import { z } from "zod";

import {
  ADMIN_AGENT_NAME_MAX,
  ADMIN_AGENT_SYSTEM_PROMPT_MAX,
  ADMIN_AGENT_TEMPLATE_MAX,
  CONTEXT_BUFFER_RATIO_MAX,
  CONTEXT_RESERVE_RATIO_MAX,
  CONTEXT_TOOL_RESULT_LIMIT_MIN,
  CONTEXT_TRIGGER_RATIO_MAX,
  REACT_GRACE_ITERS_MIN,
  REACT_MAX_ITERS_MIN,
} from "@/validation/admin";

/** 框架配置 chatConfig 请求契约:界限镜像框架 ContextConfig/ReActConfig
 *  pydantic 约束(开闭区间随 gt/ge/le 语义),summarySchema 浅验对象
 *  (键结构交框架校验)。 */
export const adminAgentChatConfigSchema = z
  .object({
    contextConfig: z.object({
      triggerRatio: z
        .number()
        .gt(0, "admin.config.error.triggerRatio")
        .lte(CONTEXT_TRIGGER_RATIO_MAX, "admin.config.error.triggerRatio"),
      reserveRatio: z
        .number()
        .gt(0, "admin.config.error.reserveRatio")
        .lt(CONTEXT_RESERVE_RATIO_MAX, "admin.config.error.reserveRatio"),
      contextBufferRatio: z
        .number()
        .min(0, "admin.config.error.contextBufferRatio")
        .max(CONTEXT_BUFFER_RATIO_MAX, "admin.config.error.contextBufferRatio"),
      compressionPrompt: z.string().max(
        ADMIN_AGENT_TEMPLATE_MAX,
        "admin.error.promptTooLong",
      ),
      summaryTemplate: z.string().max(
        ADMIN_AGENT_TEMPLATE_MAX,
        "admin.error.promptTooLong",
      ),
      summarySchema: z.record(z.string(), z.unknown()),
      toolResultLimit: z
        .number()
        .int()
        .min(CONTEXT_TOOL_RESULT_LIMIT_MIN, "admin.config.error.toolResultLimit"),
      compressionFallbackToTruncation: z.boolean(),
      compressionToolEnabled: z.boolean(),
      maxImageNum: z.number().int().min(0, "admin.config.error.maxImageNum"),
    }),
    reactConfig: z.object({
      maxIters: z
        .number()
        .int()
        .min(REACT_MAX_ITERS_MIN, "admin.config.error.maxIters"),
      structuredOutputGraceIters: z
        .number()
        .int()
        .min(REACT_GRACE_ITERS_MIN, "admin.config.error.structuredOutputGraceIters"),
      stopOnReject: z.boolean(),
      interruptionMessage: z.string().max(
        ADMIN_AGENT_SYSTEM_PROMPT_MAX,
        "admin.error.promptTooLong",
      ),
      interruptionRaiseCancelledError: z.boolean(),
    }),
    inviteConfig: z.object({
      invitable: z.boolean(),
      inviteDescription: z.string().nullable(),
    }),
  })
  .superRefine((value, ctx) => {
    if (value.contextConfig.reserveRatio >= value.contextConfig.triggerRatio) {
      ctx.addIssue({
        code: "custom",
        path: ["contextConfig"],
        message: "admin.config.error.reserveRatio",
      });
    }
    if (
      value.inviteConfig.invitable &&
      (value.inviteConfig.inviteDescription ?? "").trim() === ""
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["inviteConfig"],
        message: "admin.config.error.inviteDescription",
      });
    }
  });

export type AdminAgentChatConfigInput = z.infer<
  typeof adminAgentChatConfigSchema
>;

export const adminAgentCreateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.nameRequired")
    .max(ADMIN_AGENT_NAME_MAX, "admin.error.nameTooLong"),
  systemPrompt: z
    .string()
    .min(1, "admin.error.promptRequired")
    .max(ADMIN_AGENT_SYSTEM_PROMPT_MAX, "admin.error.promptTooLong"),
  chatConfig: adminAgentChatConfigSchema,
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
  chatConfig: adminAgentChatConfigSchema.optional(),
});

export type AdminAgentUpdateInput = z.infer<typeof adminAgentUpdateSchema>;

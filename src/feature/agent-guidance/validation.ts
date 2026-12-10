/**
 * agent-guidance 域校验单一真源:引导配置的设置入参与读出参 wire 契约。
 */
import { z } from "zod";

/** 开头提示词字数上限(建议值,待确认;与职位提示词同量级)。 */
export const OPENING_PROMPT_MAX = 2000;

/** 引导配置设置入参:主动发问开关与开头提示词;开关启用时开头提示词
    必填(启用而未配置即拒绝,防止启用后无话可装配)。 */
export const adminAgentGuidanceSchema = z
  .object({
    proactiveOnboarding: z.boolean(),
    openingPrompt: z
      .string()
      .trim()
      .min(1, "admin.error.openingPromptRequired")
      .max(OPENING_PROMPT_MAX, "admin.error.openingPromptTooLong")
      .optional(),
  })
  .refine(
    (value) => !value.proactiveOnboarding || value.openingPrompt !== undefined,
    { message: "admin.error.openingPromptRequired" },
  );

export type AdminAgentGuidanceInput = z.infer<typeof adminAgentGuidanceSchema>;

/** 引导配置读出参(agent 设置区段回显数据源;未配置由端点归一为
    {proactiveOnboarding:false, openingPrompt:null})。 */
export const adminAgentGuidanceViewSchema = z.object({
  proactiveOnboarding: z.boolean(),
  openingPrompt: z.string().nullable(),
});
export type AdminAgentGuidanceView = z.infer<
  typeof adminAgentGuidanceViewSchema
>;

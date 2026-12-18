/**
 * 预定义域校验单一真源(AXY-50):定义文件条目界限、wire 契约与客户端
 * 响应复验组合;chatConfig 结构校验同源引用 admin 域界限镜像(勿复写)。
 */
import { z } from "zod";

import {
  ADMIN_AGENT_NAME_MAX,
  ADMIN_AGENT_SYSTEM_PROMPT_MAX,
  adminAgentChatConfigSchema,
} from "@/feature/admin/validation";

/** 预定义标识界限:presetId 即防重键,slug 形态(技术默认,建议,待确认)。 */
export const PRESET_ID_MAX = 64;
export const PRESET_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** 一句话说明上限(技术默认,建议,待确认)。 */
export const PRESET_DESCRIPTION_MAX = 200;

/** 定义文件条目校验:结构界限与实例化入口同源,失配条目读取期剔除(BR-06)。 */
export const presetAgentDefinitionSchema = z.object({
  presetId: z
    .string()
    .min(1, "admin.error.presetIdRequired")
    .max(PRESET_ID_MAX, "admin.error.presetIdTooLong")
    .regex(PRESET_ID_PATTERN, "admin.error.presetIdInvalid"),
  name: z
    .string()
    .min(1, "admin.error.nameRequired")
    .max(ADMIN_AGENT_NAME_MAX, "admin.error.nameTooLong"),
  description: z
    .string()
    .min(1, "admin.error.descriptionRequired")
    .max(PRESET_DESCRIPTION_MAX, "admin.error.descriptionTooLong"),
  systemPrompt: z
    .string()
    .min(1, "admin.error.promptRequired")
    .max(ADMIN_AGENT_SYSTEM_PROMPT_MAX, "admin.error.promptTooLong")
    .optional(),
  chatConfig: adminAgentChatConfigSchema.optional(),
});

export type PresetAgentDefinitionInput = z.infer<
  typeof presetAgentDefinitionSchema
>;

/** 预定义清单视图:added 即已添加态判定真源(登记表合并结果);配置
 *  展示字段(添加确认弹窗呈现)由定义文件同源透出,未配置即缺省。 */
export const presetAgentViewSchema = z.object({
  presetId: z.string(),
  name: z.string(),
  description: z.string(),
  systemPrompt: z.string().optional(),
  chatConfig: adminAgentChatConfigSchema.optional(),
  added: z.boolean(),
  agentId: z.string().optional(),
});

export type PresetAgentView = z.infer<typeof presetAgentViewSchema>;

/** 读端点响应复验组合:预定义清单。 */
export const presetAgentViewsSchema = z.array(presetAgentViewSchema);

/** 清单读端点响应载荷(端点壳 {presets:[...]} 信封;AXY-50 编码期小修正
 *  登记:requests 复验形状与端点壳对齐)。 */
export const presetAgentsEnvelopeSchema = z.object({
  presets: presetAgentViewsSchema,
});

/** 添加回执:实例化后的框架 agent id。 */
export const presetAgentCreatedViewSchema = z.object({ agentId: z.string() });
export type PresetAgentCreatedView = z.infer<
  typeof presetAgentCreatedViewSchema
>;

/** 白名单换绑入参:预定义实例唯一可变更项(BR-03,story 裁决)。 */
export const presetAgentModelBindingUpdateSchema = z.object({
  modelConfigId: z.string().min(1, "admin.error.modelConfigRequired"),
});
export type PresetAgentModelBindingUpdateInput = z.infer<
  typeof presetAgentModelBindingUpdateSchema
>;

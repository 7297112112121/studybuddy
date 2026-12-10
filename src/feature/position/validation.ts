/**
 * position 域校验单一真源:职位界限(规则常量)、新增/编辑/模型绑定
 * 请求契约与管理视图 wire 契约,及职位清单出参契约(python 反查)。
 */
import { z } from "zod";

/** 职位界限:名称与基础提示词的字数上限,UI maxLength 与服务端复验同源。 */
export const POSITION_NAME_MAX = 20;
export const POSITION_PROMPT_MAX = 2000;

/** 职位新增入参:名称与基础提示词均必填,空白拒绝。 */
export const positionCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "admin.error.positionNameRequired")
    .max(POSITION_NAME_MAX, "admin.error.positionNameTooLong"),
  basePrompt: z
    .string()
    .trim()
    .min(1, "admin.error.positionPromptRequired")
    .max(POSITION_PROMPT_MAX, "admin.error.positionPromptTooLong"),
});

export type AdminPositionCreateInput = z.infer<typeof positionCreateSchema>;

/** 职位编辑入参:全部可选(PATCH 语义,仅提交字段参与合并)。 */
export const positionUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "admin.error.positionNameRequired")
    .max(POSITION_NAME_MAX, "admin.error.positionNameTooLong")
    .optional(),
  basePrompt: z
    .string()
    .trim()
    .min(1, "admin.error.positionPromptRequired")
    .max(POSITION_PROMPT_MAX, "admin.error.positionPromptTooLong")
    .optional(),
});

export type AdminPositionUpdateInput = z.infer<typeof positionUpdateSchema>;

/** 职位模型绑定设置入参:绑定模型配置,null 即解除绑定。 */
export const positionModelConfigSetSchema = z.object({
  modelConfigId: z
    .string()
    .uuid("admin.error.positionModelConfigRequired")
    .nullable(),
});

export type AdminPositionModelConfigSetInput = z.infer<
  typeof positionModelConfigSetSchema
>;

/** 职位管理视图(wire 出参):日期折 ISO 字符串。 */
export const positionViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  basePrompt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type PositionView = z.infer<typeof positionViewSchema>;
export const positionViewsSchema = z.array(positionViewSchema);

/** 职位清单:内部读端点成功载荷——python 职位读取工具消费,仅管理员
 *  配置的职位(不含用户级角色)。 */
export const internalPositionsSchema = z.object({
  positions: z.array(positionViewSchema),
});

export type InternalPositions = z.infer<typeof internalPositionsSchema>;

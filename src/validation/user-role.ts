/**
 * 用户角色域校验单一真源:规则常量(名称与提示词字数界限)与 wire 契约
 * (创建、修改请求 schema,读端点响应视图 schema 及其组合);UI 控件
 * maxLength、服务端复验与客户端响应复验同源引用本文件。
 */
import { z } from "zod";

/** 用户级角色名称字数上限(与职位名称界限不同源,独立常量)。 */
export const USER_ROLE_NAME_MAX = 50;

/** 用户级角色提示词字数上限(与消息文本上限同值但语义不同,独立常量)。 */
export const USER_ROLE_PROMPT_MAX = 2000;

/** 角色创建入参:职位必选,名称与提示词必填、空白拒绝;同一职位下已有
    角色时由服务端转为修改(不产生第二个)。 */
export const userRoleUpsertSchema = z.object({
  positionId: z.string().uuid("chat.error.userRolePositionRequired"),
  name: z
    .string()
    .trim()
    .min(1, "chat.error.userRoleNameRequired")
    .max(USER_ROLE_NAME_MAX, "chat.error.userRoleNameTooLong"),
  prompt: z
    .string()
    .trim()
    .min(1, "chat.error.userRolePromptRequired")
    .max(USER_ROLE_PROMPT_MAX, "chat.error.userRolePromptTooLong"),
});

export type UserRoleUpsertInput = z.infer<typeof userRoleUpsertSchema>;

/** 角色修改入参:名称与提示词均可改,至少提交一项(全量确认后的最终内容)。 */
export const userRoleUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "chat.error.userRoleNameRequired")
      .max(USER_ROLE_NAME_MAX, "chat.error.userRoleNameTooLong")
      .optional(),
    prompt: z
      .string()
      .trim()
      .min(1, "chat.error.userRolePromptRequired")
      .max(USER_ROLE_PROMPT_MAX, "chat.error.userRolePromptTooLong")
      .optional(),
  })
  .refine((value) => value.name !== undefined || value.prompt !== undefined, {
    message: "chat.error.userRoleNothingToUpdate",
  });

export type UserRoleUpdateInput = z.infer<typeof userRoleUpdateSchema>;

/** 角色管理视图(wire 出参):日期折 ISO 字符串。 */
export const userRoleViewSchema = z.object({
  agentId: z.string(),
  positionId: z.string(),
  name: z.string(),
  prompt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type UserRoleView = z.infer<typeof userRoleViewSchema>;
export const userRoleViewsSchema = z.array(userRoleViewSchema);

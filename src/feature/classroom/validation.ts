/**
 * 课堂草稿域校验单一真源:语言档位词汇、内容上限规则(BR-05),草稿写
 * 端点入参与读端点视图的 wire 契约,及客户端响应复验组合。
 * 空态语义:读端点载荷为 null 表示草稿记录不存在(从未保存过),与内容
 * 是否为空无关;内容可空即"空内容"(BR-04)。
 */
import { z } from "zod";

/** 语言档位词汇(单一来源:数据库枚举 classroom_language 与编辑器装配均与此对齐)。 */
export const CLASSROOM_LANGUAGES = [
  "python",
  "javascript",
  "java",
  "cpp",
] as const;

export type ClassroomLanguage = (typeof CLASSROOM_LANGUAGES)[number];

/** 内容长度上限:64KB(C-3 已裁定);超限保存拒收(INVALID_INPUT 字段级错误)。 */
export const CLASSROOM_CONTENT_MAX = 65536;

/** 草稿写端点(PUT)入参契约。 */
export const classroomDraftInputSchema = z.object({
  content: z.string().max(CLASSROOM_CONTENT_MAX),
  language: z.enum(CLASSROOM_LANGUAGES),
});

export type ClassroomDraftInput = z.infer<typeof classroomDraftInputSchema>;

/** 草稿视图(读端点载荷):updatedAt 为 ISO 字符串 wire 形态。 */
export const classroomDraftViewSchema = z.object({
  content: z.string().max(CLASSROOM_CONTENT_MAX).nullable(),
  language: z.enum(CLASSROOM_LANGUAGES),
  updatedAt: z.string(),
});

export type ClassroomDraftView = z.infer<typeof classroomDraftViewSchema>;

/** 草稿读端点响应复验组合:载荷可空(null=空态)。 */
export const classroomDraftViewNullableSchema =
  classroomDraftViewSchema.nullable();

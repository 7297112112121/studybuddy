/**
 * 课堂代码域校验单一真源:语言档位词汇、名称界限、内容上限,课堂代码
 * 端点族的请求/响应 wire 契约,及客户端响应复验组合。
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

/** 内容长度上限:64KB;超限保存拒收(INVALID_INPUT 字段级错误)。 */
export const CLASSROOM_CONTENT_MAX = 65536;

/** 名称上限:去首尾空白后 1~50 字符。 */
export const CLASSROOM_NAME_MAX = 50;

/** 名称界限:输出即去首尾空白后的入库形态;message 为 i18n 文案键。 */
export const classroomCodeNameSchema = z
  .string()
  .trim()
  .min(1, "classroom.error.nameRequired")
  .max(CLASSROOM_NAME_MAX, "classroom.error.nameTooLong");

/** 课堂代码新建端点(POST)入参契约。 */
export const createClassroomCodeInputSchema = z.object({
  name: classroomCodeNameSchema,
});

export type CreateClassroomCodeInput = z.infer<
  typeof createClassroomCodeInputSchema
>;

/** 课堂代码列表项视图:updatedAt 为 ISO 字符串 wire 形态;仅元数据不含内容。 */
export const classroomCodeListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  language: z.enum(CLASSROOM_LANGUAGES),
  updatedAt: z.string(),
});

export type ClassroomCodeListItem = z.infer<typeof classroomCodeListItemSchema>;

/** 课堂代码列表视图:携带上次打开指针,空值即无指针(恢复时回落第一份)。 */
export const classroomCodeListViewSchema = z.object({
  items: z.array(classroomCodeListItemSchema),
  lastOpenedCodeId: z.string().nullable(),
});

export type ClassroomCodeListView = z.infer<typeof classroomCodeListViewSchema>;

/** 课堂代码视图(按份读端点载荷):content 可空即空内容。 */
export const classroomCodeViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  content: z.string().max(CLASSROOM_CONTENT_MAX).nullable(),
  language: z.enum(CLASSROOM_LANGUAGES),
  updatedAt: z.string(),
});

export type ClassroomCodeView = z.infer<typeof classroomCodeViewSchema>;

/** 课堂代码按份写端点(PUT)入参契约:内容+语言同次覆盖保存。 */
export const saveClassroomCodeInputSchema = z.object({
  content: z.string().max(CLASSROOM_CONTENT_MAX),
  language: z.enum(CLASSROOM_LANGUAGES),
});

export type SaveClassroomCodeInput = z.infer<
  typeof saveClassroomCodeInputSchema
>;

/** 上次打开指针写端点(PUT)入参契约:空值即清除指针。 */
export const lastOpenedCodeInputSchema = z.object({
  codeId: z.string().nullable(),
});

export type LastOpenedCodeInput = z.infer<typeof lastOpenedCodeInputSchema>;

/** 运行超时上限:10 秒;执行引擎侧按此强制,适配器超时参数与文案插值同源注入。 */
export const CLASSROOM_RUN_TIMEOUT_MS = 10000;

/** 运行输出单侧上限(stdout/stderr 各自):超限截断呈现并标注;服务端截断兜底,契约不复写界限。 */
export const CLASSROOM_RUN_OUTPUT_MAX = 65536;

/** 可运行语言集合:当前为四档全支持(执行环境裁定);集合收缩仅动此处,入口判定与端点防御同源引用。 */
export const RUNNABLE_LANGUAGES = CLASSROOM_LANGUAGES;

/** 可运行判定:语言档位是否在可运行集合内。 */
export function isRunnableLanguage(language: ClassroomLanguage): boolean {
  return (RUNNABLE_LANGUAGES as readonly string[]).includes(language);
}

/** 运行记录终态词汇(单一来源:数据库枚举 classroom_run_status 与结果呈现均与此对齐)。 */
export const CLASSROOM_RUN_STATUSES = [
  "completed",
  "timeout",
  "failed",
] as const;

export type ClassroomRunStatus = (typeof CLASSROOM_RUN_STATUSES)[number];

/** 课堂代码运行端点(POST)入参契约:内容为发起时刻编辑器快照,无需先保存。 */
export const classroomRunInputSchema = z.object({
  codeId: z.string(),
  language: z.enum(CLASSROOM_LANGUAGES),
  content: z.string().max(CLASSROOM_CONTENT_MAX),
});

export type ClassroomRunInput = z.infer<typeof classroomRunInputSchema>;

/** 运行记录滚动保留条数:每份代码保留最近 10 次,超出淘汰最旧。 */
export const CLASSROOM_RUN_KEEP_COUNT = 10;

/** 课堂代码运行结果视图:输出与报错分离,终态一次写入(追加型,不再修改);message 承载引擎侧失败原因,供失败提示呈现。 */
export const classroomRunViewSchema = z.object({
  runId: z.string(),
  status: z.enum(CLASSROOM_RUN_STATUSES),
  stdout: z.string().nullable(),
  stderr: z.string().nullable(),
  durationMs: z.number().int().nonnegative(),
  truncated: z.boolean(),
  message: z.string().nullable(),
});

export type ClassroomRunView = z.infer<typeof classroomRunViewSchema>;

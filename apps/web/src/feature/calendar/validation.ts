/**
 * 日历域校验单一真源:时刻格式、日期/周一/年月严格判定与年月 wire
 * 解析/序列化(规则),条目写端点入参、读端点查询参数与条目视图的
 * wire 契约,及客户端响应复验组合。
 * 日期语义是字面日期 "YYYY-MM-DD"(单时区假设),时刻一律 "HH:MM";
 * month 入参为 1~12(产品口径),不是 JS Date 的 0~11。
 */
import { z } from "zod";

import { daysInMonth } from "@/util/date";

/** "HH:MM" 分钟粒度格式(时刻契约单一来源:schema 校验与 timeToMinutes 共用)。 */
export const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 本地完整日期时间 "YYYY-MM-DDTHH:MM"(分钟粒度,与 datetime-local 同形)。 */
export const DATETIME_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

/** 严格校验 "YYYY-MM-DD":格式合法且为真实存在的日历日(拒收 2026-02-30)。 */
export function isValidDateString(value: string): value is string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

/** 严格校验完整本地日期时间 "YYYY-MM-DDTHH:MM":格式合法且日期真实存在。 */
export function isValidDateTimeString(value: string): value is string {
  if (!DATETIME_LOCAL_RE.test(value)) return false;
  return isValidDateString(value.slice(0, 10));
}

/** 完整日期时间 → 日期部分 "YYYY-MM-DD"(wire 收口)。 */
export function dateOfDateTime(value: string): string {
  return value.slice(0, 10);
}

/** 完整日期时间 → 时刻部分 "HH:MM"(wire 收口)。 */
export function timeOfDateTime(value: string): string {
  return value.slice(11, 16);
}

/** 日期 "YYYY-MM-DD" + 时刻 "HH:MM" → 完整日期时间(槽位预填等 wire 拼接收口)。 */
export function combineDateAndTime(date: string, time: string): string {
  return `${date}T${time}`;
}

/** wire 完整日期时间 → DB timestamp 列写入值(无时区墙钟 "YYYY-MM-DD HH:MM:00")。 */
export function dateTimeToTimestamp(value: string): string {
  return `${value.replace("T", " ")}:00`;
}

/** DB timestamp 列读出值 → wire 完整日期时间(截到分钟 "YYYY-MM-DDTHH:MM")。 */
export function timestampToDateTime(value: string): string {
  return `${value.slice(0, 10)}T${value.slice(11, 16)}`;
}

/** 严格校验入参为合法 "YYYY-MM-DD" 且确为周一(地址栏 week 参数的格式约束)。 */
export function isValidWeekStart(value: string): value is string {
  if (!isValidDateString(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  // 该日星期(周日为 0),周一为 1;不经 service 的周锚点工具(weekStartFor)判定以免校验层↔service 成环
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 1;
}

/** 严格校验年月读参数:year 为 1~9999、month 为 1~12 且均为整数(月度查询入参约束)。 */
export function isValidYearMonth(year: number, month: number): boolean {
  return (
    Number.isInteger(year) &&
    Number.isInteger(month) &&
    year >= 1 &&
    year <= 9999 &&
    month >= 1 &&
    month <= 12
  );
}

/** 解析 "YYYY-MM" wire 格式:格式合法且为真实年月才返回数字对,否则 null。 */
export function parseYearMonth(
  raw: string | undefined,
): { year: number; month: number } | null {
  if (raw === undefined || !/^\d{4}-\d{2}$/.test(raw)) return null;
  const [year, month] = raw.split("-").map(Number);
  if (!isValidYearMonth(year, month)) return null;
  return { year, month };
}

/** year/month → "YYYY-MM"(wire 序列化,月份零填充)。 */
export function formatYearMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** 条目新增/编辑入参的结构与字段规则;message 直接承载 i18n key。 */
export const calendarEntryInputSchema = z
  .object({
    date: z
      .string()
      .refine(isValidDateString, { message: "calendar.error.invalidDate" }), // 日期必须为合法 "YYYY-MM-DD"
    title: z
      .string()
      .min(1, { message: "calendar.error.titleRequired" }) // 标题必填
      .max(50, { message: "calendar.error.titleTooLong" }), // 上限 50 字(UI 已被 maxLength=50 挡住,此处后端兜底)
    content: z
      .string()
      .max(2000, { message: "calendar.error.contentTooLong" })
      .nullable(), // 具体内容,纯文本不做格式化;上限 2000 字(UI 已被 maxLength=2000 挡住,此处后端兜底)
    startTime: z
      .string()
      .refine(isValidDateTimeString, { message: "calendar.error.invalidTime" })
      .nullable(), // 完整本地日期时间 "YYYY-MM-DDTHH:MM" 或 null
    endTime: z
      .string()
      .refine(isValidDateTimeString, { message: "calendar.error.invalidTime" })
      .nullable(), // 完整本地日期时间 "YYYY-MM-DDTHH:MM" 或 null
  })
  // 开始留空时结束不得有值(服务端半边;UI 半边是控件禁用)
  .refine((value) => value.endTime === null || value.startTime !== null, {
    path: ["endTime"],
    message: "calendar.error.endTimeAfterStart",
  })
  // 结束须晚于开始;固定宽度零填充 "YYYY-MM-DDTHH:MM" 字符串比较即日期时间比较
  .refine(
    (value) =>
      value.startTime === null ||
      value.endTime === null ||
      value.endTime > value.startTime,
    {
      path: ["endTime"],
      message: "calendar.error.endTimeAfterStart",
    },
  )
  // 时间范围开关态在载荷中编码:关闭=双 null、开启=双非 null——禁止「仅开始」
  // 形态写入(存量只出不进);开启态下双均缺由客户端提交门拦截
  .refine((value) => (value.startTime === null) === (value.endTime === null), {
    path: ["endTime"],
    message: "calendar.error.endTimeRequired",
  });

export type CalendarEntryInput = z.infer<typeof calendarEntryInputSchema>;

/** 条目新增入参(计划内新建同口径):基础条目字段 + 可选归属(直接落归属)
 *  + 可选定序值。归属变更运行期唯一经收纳/移出端点,本 schema 不承载换绑
 *  (堵住 PUT 通道绕过归属约束换绑)。 */
export const calendarEntryCreateInputSchema = calendarEntryInputSchema.extend({
  planId: z.uuid({ message: "calendar.error.invalidPlan" }).optional(),
  orderValue: z.number().int().nullable().optional(),
});
export type CalendarEntryCreateInput = z.infer<
  typeof calendarEntryCreateInputSchema
>;

/** 条目更新入参:仅定序值可选(无时间日程在计划内的顺序;归属不变更)。 */
export const calendarEntryUpdateInputSchema = calendarEntryInputSchema.extend({
  orderValue: z.number().int().nullable().optional(),
});
export type CalendarEntryUpdateInput = z.infer<
  typeof calendarEntryUpdateInputSchema
>;

/** 条目集合查询参数契约:周锚点(week)、月度(view=month&month)或收纳候选
 *  (scope=unplanned,本人无计划日程集合),读端点入参单一来源。 */
export const calendarEntriesQuerySchema = z.union([
  z.object({ week: z.string().refine(isValidWeekStart) }),
  z.object({
    view: z.literal("month"),
    month: z
      .string()
      .refine((value) => parseYearMonth(value) !== null)
      .transform((value) => parseYearMonth(value)!),
  }),
  z.object({ scope: z.literal("unplanned") }),
]);

export type CalendarEntriesQuery = z.infer<typeof calendarEntriesQuerySchema>;

/** 条目视图:读端点成功载荷的形状,客户端契约切面复验与服务端测试断言
 *  共用;只描述 wire 现状,不复用请求侧字段规则(如标题上限),避免历史
 *  数据被读路径误杀。 */
export const calendarEntryViewSchema = z.object({
  id: z.string(),
  date: z.string().refine(isValidDateString),
  title: z.string(),
  content: z.string().nullable(),
  startTime: z.string().refine(isValidDateTimeString).nullable(),
  endTime: z.string().refine(isValidDateTimeString).nullable(),
});

export type CalendarEntryView = z.infer<typeof calendarEntryViewSchema>;

/** 条目集合响应复验组合。 */
export const calendarEntryViewsSchema = z.array(calendarEntryViewSchema);

/** 字段级错误:键随条目入参 schema 字段推导,值为 i18n messageKey(前端渲染错误文案的唯一来源)。 */
export type CalendarFieldErrors = Partial<
  Record<keyof CalendarEntryInput, string>
>;

/**
 * AXY-63 课表课程契约:手动录入/PDF 上传/整门更新/周查询与课程日程视图
 * (条目视图同形 + courseId 归属标识)。既有条目 schema 与视图保持不动。
 */

/** PDF 单文件大小上限(前后端一致,开发者确认 5MB)。 */
export const TIMETABLE_PDF_MAX_BYTES = 5 * 1024 * 1024;

/** 课程周次范围(1~30,开发者确认)。 */
export const TIMETABLE_WEEK_MIN = 1;
export const TIMETABLE_WEEK_MAX = 30;

/** 单双周取值集合。 */
export const TIMETABLE_WEEK_PARITIES = ["all", "odd", "even"] as const;
export type TimetableWeekParity = (typeof TIMETABLE_WEEK_PARITIES)[number];

/** 课程时间 "HH:MM" 格式判定。 */
function isValidHhmm(value: string): boolean {
  return TIME_HHMM_RE.test(value);
}

/** PDF data URL 判定:前缀为 application/pdf;base64、可解码、≤5MB 且以 PDF 魔数开头。 */
export function isValidPdfDataUrl(value: string): boolean {
  const prefix = "data:application/pdf;base64,";
  if (!value.startsWith(prefix)) return false;
  const base64 = value.slice(prefix.length);
  if (base64.length === 0 || base64.length % 4 !== 0) return false;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return false;
  let bytes: Uint8Array;
  try {
    const binary = atob(base64);
    bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  } catch {
    return false;
  }
  if (bytes.byteLength > TIMETABLE_PDF_MAX_BYTES) return false;
  // PDF 魔数 "%PDF-" 前置检查(损坏/非 PDF 内容拦截)
  return (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

/** 手动创建课程入参:字段规则 + 结束晚于开始 + 结束周不早于开始周。 */
export const timetableCourseInputSchema = z
  .object({
    title: z
      .string()
      .min(1, { message: "calendar.error.titleRequired" })
      .max(50, { message: "calendar.error.titleTooLong" }),
    content: z
      .string()
      .max(2000, { message: "calendar.error.contentTooLong" })
      .nullable(),
    weekday: z
      .number()
      .int()
      .min(1, { message: "calendar.error.weekdayInvalid" })
      .max(7, { message: "calendar.error.weekdayInvalid" }),
    startTime: z
      .string()
      .refine(isValidHhmm, { message: "calendar.error.invalidTime" }),
    endTime: z
      .string()
      .refine(isValidHhmm, { message: "calendar.error.invalidTime" }),
    startWeek: z
      .number()
      .int()
      .min(TIMETABLE_WEEK_MIN, { message: "calendar.error.weekOutOfRange" })
      .max(TIMETABLE_WEEK_MAX, { message: "calendar.error.weekOutOfRange" }),
    endWeek: z
      .number()
      .int()
      .min(TIMETABLE_WEEK_MIN, { message: "calendar.error.weekOutOfRange" })
      .max(TIMETABLE_WEEK_MAX, { message: "calendar.error.weekOutOfRange" }),
    weekParity: z.enum(TIMETABLE_WEEK_PARITIES, {
      message: "calendar.error.invalidParity",
    }),
    firstWeekMonday: z
      .string()
      .refine(isValidWeekStart, { message: "calendar.error.invalidWeekStart" }),
  })
  .refine((value) => value.endTime > value.startTime, {
    path: ["endTime"],
    message: "calendar.error.endTimeAfterStart",
  })
  .refine((value) => value.endWeek >= value.startWeek, {
    path: ["endWeek"],
    message: "calendar.error.weekRangeInvalid",
  });
export type TimetableCourseInput = z.infer<typeof timetableCourseInputSchema>;

/** 整门更新入参:仅事项/具体内容/时间范围(时刻),周几/周次/单双周不可改。 */
export const timetableCourseUpdateInputSchema = z
  .object({
    title: z
      .string()
      .min(1, { message: "calendar.error.titleRequired" })
      .max(50, { message: "calendar.error.titleTooLong" }),
    content: z
      .string()
      .max(2000, { message: "calendar.error.contentTooLong" })
      .nullable(),
    startTime: z
      .string()
      .refine(isValidHhmm, { message: "calendar.error.invalidTime" }),
    endTime: z
      .string()
      .refine(isValidHhmm, { message: "calendar.error.invalidTime" }),
  })
  .refine((value) => value.endTime > value.startTime, {
    path: ["endTime"],
    message: "calendar.error.endTimeAfterStart",
  });
export type TimetableCourseUpdateInput = z.infer<
  typeof timetableCourseUpdateInputSchema
>;

/** PDF 上传入参:第 1 周周一 + PDF data URL(≤5MB)。 */
export const timetablePdfUploadInputSchema = z.object({
  firstWeekMonday: z
    .string()
    .refine(isValidWeekStart, { message: "calendar.error.invalidWeekStart" }),
  dataUrl: z
    .string()
    .min(1, { message: "calendar.error.pdfRequired" })
    .refine(isValidPdfDataUrl, { message: "calendar.error.pdfInvalid" }),
});
export type TimetablePdfUploadInput = z.infer<
  typeof timetablePdfUploadInputSchema
>;

/** 课表周读查询入参:周一锚点 week。 */
export const timetableCoursesQuerySchema = z.object({
  week: z
    .string()
    .refine(isValidWeekStart, { message: "calendar.error.invalidWeekStart" }),
});
export type TimetableCoursesQuery = z.infer<typeof timetableCoursesQuerySchema>;

/** 课程日程视图:与条目视图同形 + courseId 归属标识(id 为派生发生标识)。 */
export const timetableOccurrenceViewSchema = calendarEntryViewSchema.extend({
  courseId: z.string(),
});
export type TimetableOccurrenceView = z.infer<
  typeof timetableOccurrenceViewSchema
>;

/** 课程日程集合响应复验组合。 */
export const timetableOccurrenceViewsSchema = z.array(
  timetableOccurrenceViewSchema,
);

/** 日历展示项:普通条目(courseId 缺省)或课程日程(courseId 在场)。 */
export type CalendarDisplayItem = CalendarEntryView & { courseId?: string };

/** 课表字段级错误:键随课程/上传入参 schema 字段推导。 */
export type TimetableCourseFieldErrors = Partial<
  Record<
    | keyof TimetableCourseInput
    | keyof TimetableCourseUpdateInput
    | keyof TimetablePdfUploadInput,
    string
  >
>;

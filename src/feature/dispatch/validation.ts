/**
 * 投送域校验单一真源:定时规格界限(闹钟式粒度)、动作与内容文本契约、
 * 请求/响应 wire 契约;界限为业务裁决(BR-4/BR-5/BR-8),字段互斥以
 * superRefine 表达。
 */
import { z } from "zod";

export const DISPATCH_CONTENT_MAX = 2000;
export const DISPATCH_NAME_MAX = 50;

/** 定时形态(闹钟式粒度):once 一次性时刻;daily/weekly/monthly 周期。 */
export const DISPATCH_SCHEDULE_MODES = [
  "once",
  "daily",
  "weekly",
  "monthly",
] as const;
export type DispatchScheduleMode = (typeof DISPATCH_SCHEDULE_MODES)[number];

/** 动作二选:greet 主动开口;report 静默执行后汇报(contentText 兼任任务指令)。 */
export const DISPATCH_ACTION_TYPES = ["greet", "report"] as const;
export type DispatchActionType = (typeof DISPATCH_ACTION_TYPES)[number];

/** 时刻界限 HH:mm。 */
export const DISPATCH_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 周几界限(0=周日)。 */
export const DISPATCH_WEEKDAY_MIN = 0;
export const DISPATCH_WEEKDAY_MAX = 6;

/** 每月几号界限。 */
export const DISPATCH_DAY_MIN = 1;
export const DISPATCH_DAY_MAX = 31;

/** 闹钟式定时规格(字段互斥完整):
 *  once→onceAt 必填;daily→time 必填;weekly→time+weekday;monthly→time+dayOfMonth。 */
export const dispatchScheduleSpecSchema = z
  .object({
    mode: z.enum(DISPATCH_SCHEDULE_MODES),
    onceAt: z.string().optional(),
    time: z
      .string()
      .regex(DISPATCH_TIME_RE, "dispatch.error.timeFormat")
      .optional(),
    weekday: z
      .number()
      .int()
      .min(DISPATCH_WEEKDAY_MIN, "dispatch.error.weekdayRange")
      .max(DISPATCH_WEEKDAY_MAX, "dispatch.error.weekdayRange")
      .optional(),
    dayOfMonth: z
      .number()
      .int()
      .min(DISPATCH_DAY_MIN, "dispatch.error.dayRange")
      .max(DISPATCH_DAY_MAX, "dispatch.error.dayRange")
      .optional(),
  })
  .superRefine((spec, ctx) => {
    const requireField = (field: string) => {
      ctx.addIssue({
        code: "custom",
        path: [field],
        message: `dispatch.error.${field}Required`,
      });
    };
    if (spec.mode === "once" && spec.onceAt === undefined) {
      requireField("onceAt");
    }
    if (spec.mode === "daily" && spec.time === undefined) {
      requireField("time");
    }
    if (spec.mode === "weekly" && spec.time === undefined) {
      requireField("time");
    }
    if (spec.mode === "weekly" && spec.weekday === undefined) {
      requireField("weekday");
    }
    if (spec.mode === "monthly" && spec.time === undefined) {
      requireField("time");
    }
    if (spec.mode === "monthly" && spec.dayOfMonth === undefined) {
      requireField("dayOfMonth");
    }
    // 非本形态字段不得携带(BR-4 互斥)
    if (spec.mode !== "once" && spec.onceAt !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["onceAt"],
        message: "dispatch.error.exclusiveField",
      });
    }
    if (
      spec.mode !== "daily" &&
      spec.mode !== "weekly" &&
      spec.mode !== "monthly" &&
      spec.time !== undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["time"],
        message: "dispatch.error.exclusiveField",
      });
    }
    if (spec.mode !== "weekly" && spec.weekday !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["weekday"],
        message: "dispatch.error.exclusiveField",
      });
    }
    if (spec.mode !== "monthly" && spec.dayOfMonth !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["dayOfMonth"],
        message: "dispatch.error.exclusiveField",
      });
    }
  });

export type DispatchScheduleSpec = z.infer<typeof dispatchScheduleSpecSchema>;

/** 投送创建请求契约(BR-4/BR-5):定时规格、动作二选、内容文本必填。 */
export const dispatchRuleCreateSchema = z.object({
  agentId: z.string().min(1, "dispatch.error.agentRequired"),
  scheduleSpec: dispatchScheduleSpecSchema,
  actionType: z.enum(DISPATCH_ACTION_TYPES),
  contentText: z
    .string()
    .min(1, "dispatch.error.contentRequired")
    .max(DISPATCH_CONTENT_MAX, "dispatch.error.contentTooLong"),
  /** 创建即启用走启用确认语义;缺省保存为停用。 */
  enabled: z.boolean().default(false),
});

export type DispatchRuleCreateInput = z.infer<typeof dispatchRuleCreateSchema>;

/** 投送更新请求契约:全部可选(PATCH 部分更新语义)。 */
export const dispatchRuleUpdateSchema = z.object({
  scheduleSpec: dispatchScheduleSpecSchema.optional(),
  actionType: z.enum(DISPATCH_ACTION_TYPES).optional(),
  contentText: z
    .string()
    .min(1, "dispatch.error.contentRequired")
    .max(DISPATCH_CONTENT_MAX, "dispatch.error.contentTooLong")
    .optional(),
});

export type DispatchRuleUpdateInput = z.infer<typeof dispatchRuleUpdateSchema>;

/** 投送规则清单查询契约(按 agentId 过滤)。 */
export const dispatchRulesQuerySchema = z.object({
  agentId: z.string().min(1, "dispatch.error.agentRequired"),
});

/** 投送启停请求契约(BR-3:启用/停用均为经确认的动作)。 */
export const dispatchRuleEnabledSchema = z.object({
  enabled: z.boolean(),
});

/** 投送视图 wire 契约(客户端响应复验同源)。 */
export const dispatchRuleViewSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  scheduleSpec: dispatchScheduleSpecSchema,
  actionType: z.enum(DISPATCH_ACTION_TYPES),
  contentText: z.string(),
  enabled: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type DispatchRuleView = z.infer<typeof dispatchRuleViewSchema>;

export const dispatchRuleViewsSchema = z.array(dispatchRuleViewSchema);

/** 创建回执。 */
export const dispatchRuleCreatedViewSchema = z.object({ id: z.string() });

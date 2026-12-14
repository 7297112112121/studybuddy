/**
 * 计划域校验单一真源:计划名称规则与归属 wire 契约(规则),计划读写端点
 * 入参与视图契约,及客户端响应复验组合。日程条目 wire 契约单一真源在
 * calendar/validation.ts;线性视图条目载荷复用条目视图并扩展定序值。
 */
import { z } from "zod";

import {
  calendarEntryViewSchema,
  isValidDateString,
} from "@/feature/calendar/validation";

/** 计划名称规则:必填 1~50 字(沿用条目标题上限口径);message 直接承载 i18n key。 */
const planNameSchema = z
  .string()
  .min(1, { message: "plan.error.nameRequired" })
  .max(50, { message: "plan.error.nameTooLong" });

/** 计划创建入参。 */
export const planCreateInputSchema = z.object({ name: planNameSchema });
export type PlanCreateInput = z.infer<typeof planCreateInputSchema>;

/** 计划重命名入参(与创建同形,独立命名表达语义)。 */
export const planRenameInputSchema = planCreateInputSchema;
export type PlanRenameInput = PlanCreateInput;

/** 计划视图:列表读端点成功载荷(派生起止只在线性视图载荷出现,列表不驮)。 */
export const planViewSchema = z.object({
  id: z.string(),
  name: z.string(),
});
export type PlanView = z.infer<typeof planViewSchema>;

/** 计划视图集合响应复验组合。 */
export const planViewsSchema = z.array(planViewSchema);

/** 派生起止区间:成员日程最早/最晚日期字面值,空计划为 null。 */
export const planRangeSchema = z
  .object({
    start: z.string().refine(isValidDateString),
    end: z.string().refine(isValidDateString),
  })
  .nullable();
export type PlanRange = z.infer<typeof planRangeSchema>;

/** 线性视图条目:条目视图 + 定序值(仅「归属计划且无时间」时有含义)。 */
export const planEntryViewSchema = calendarEntryViewSchema.extend({
  orderValue: z.number().int().nullable(),
});
export type PlanEntryView = z.infer<typeof planEntryViewSchema>;

/** 线性视图读端点成功载荷:计划头(含派生区间)+ 按排序规则定型的成员集合。 */
export const planEntriesViewSchema = z.object({
  plan: z.object({ id: z.string(), name: z.string(), range: planRangeSchema }),
  entries: z.array(planEntryViewSchema),
});
export type PlanEntriesView = z.infer<typeof planEntriesViewSchema>;

/** 收纳入参:目标条目 id(候选=本人无计划日程;换绑在服务端拒绝)。 */
export const planCollectInputSchema = z.object({
  entryId: z.string().min(1),
});
export type PlanCollectInput = z.infer<typeof planCollectInputSchema>;

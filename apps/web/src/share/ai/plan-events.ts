/**
 * 计划 AI 写链路的 CUSTOM 事件契约(AXY-41):python 工具写成功后发
 * plan_changed(变更通知,消费为同屏计划视图整域重取)。载荷为最小集,
 * 字段保持 wire 原形;chat-stream 将其映射为 transient UI data part
 * (不入消息历史,仅 onData 消费)。词汇与形态对齐 calendar-events.ts
 * (AXY-35),域词汇独立文件,不与日历域共用。
 */
import { z } from "zod";

/** 会话事件流 CUSTOM 事件名。 */
export const PLAN_CHANGED_EVENT = "plan_changed";

/** UI data part 类型(AI SDK UI message stream 线上词汇,data- 前缀)。 */
export const PLAN_CHANGED_PART = "data-plan-changed";

/** 计划变更动作词汇:created/updated/deleted 为计划自身,collected/removed
 *  为日程归属变化。 */
export const PLAN_CHANGED_ACTIONS = [
  "created",
  "updated",
  "deleted",
  "collected",
  "removed",
] as const;

/** 计划变更通知载荷(变更摘要最小集:动作 + 计划标识 + 归属动作时
 *  附日程标识)。 */
export const planChangedDataSchema = z.object({
  action: z.enum(PLAN_CHANGED_ACTIONS),
  planId: z.string().min(1),
  entryId: z.string().min(1).nullable(),
});
export type PlanChangedData = z.infer<typeof planChangedDataSchema>;

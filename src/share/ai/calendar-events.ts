/**
 * 日程 AI 写链路的 CUSTOM 事件契约(AXY-35):python 工具写成功后发
 * calendar_changed(变更通知,消费为同屏日历整域重取)。载荷为最小集,
 * 字段保持 wire 原形;chat-stream 将其映射为 transient UI data part
 * (不入消息历史,仅 onData 消费)。
 */
import { z } from "zod";

/** 会话事件流 CUSTOM 事件名。 */
export const CALENDAR_CHANGED_EVENT = "calendar_changed";

/** UI data part 类型(AI SDK UI message stream 线上词汇,data- 前缀)。 */
export const CALENDAR_CHANGED_PART = "data-calendar-changed";

/** 日程变更通知载荷(变更摘要最小集:动作 + 条目标识)。 */
export const calendarChangedDataSchema = z.object({
  action: z.enum(["created", "updated", "deleted"]),
  entryId: z.string().min(1),
});
export type CalendarChangedData = z.infer<typeof calendarChangedDataSchema>;

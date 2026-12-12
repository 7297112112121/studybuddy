/**
 * 日程 AI 写链路的 CUSTOM 事件契约(AXY-35):python 工具写成功后发
 * calendar_changed(变更通知,消费为同屏日历整域重取);删除发起时发
 * calendar_delete_confirm_requested(确认卡片载荷)。载荷为最小集,
 * 字段保持 wire 原形;chat-stream 将两者映射为 UI data part——变更
 * transient(不入消息历史,仅 onData 消费),确认卡片非 transient
 * (留存对话流,刷新后呈失效态)。
 */
import { z } from "zod";

/** 会话事件流 CUSTOM 事件名。 */
export const CALENDAR_CHANGED_EVENT = "calendar_changed";
export const CALENDAR_DELETE_CONFIRM_EVENT =
  "calendar_delete_confirm_requested";

/** UI data part 类型(AI SDK UI message stream 线上词汇,data- 前缀)。 */
export const CALENDAR_CHANGED_PART = "data-calendar-changed";
export const CALENDAR_DELETE_CONFIRM_PART = "data-calendar-delete-confirm";

/** 日程变更通知载荷(变更摘要最小集:动作 + 条目标识)。 */
export const calendarChangedDataSchema = z.object({
  action: z.enum(["created", "updated", "deleted"]),
  entryId: z.string().min(1),
});
export type CalendarChangedData = z.infer<typeof calendarChangedDataSchema>;

/** 删除确认卡片载荷(最小完备:定位确认标记与目标条目 + 卡片展示标题)。 */
export const calendarDeleteConfirmDataSchema = z.object({
  requestId: z.string().min(1),
  entryId: z.string().min(1),
  title: z.string().min(1),
});
export type CalendarDeleteConfirmData = z.infer<
  typeof calendarDeleteConfirmDataSchema
>;

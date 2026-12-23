/**
 * 课堂代码 AI 写链路的 CUSTOM 事件契约(AXY-39):python 工具写成功后发
 * classroom_changed(变更通知,消费为同屏课堂视图整域重取;created 动作
 * 附带自动打开编排)。载荷为最小集,字段保持 wire 原形;chat-stream 将其
 * 映射为 transient UI data part(不入消息历史,仅 onData 消费)。词汇与
 * 形态对齐 plan-events.ts(AXY-41),域词汇独立文件,不与日历/计划域共用。
 */
import { z } from "zod";

/** 会话事件流 CUSTOM 事件名。 */
export const CLASSROOM_CHANGED_EVENT = "classroom_changed";

/** UI data part 类型(AI SDK UI message stream 线上词汇,data- 前缀)。 */
export const CLASSROOM_CHANGED_PART = "data-classroom-changed";

/** 课堂代码变更动作词汇:created/updated/renamed/deleted(语言切换归
 *  updated)。 */
export const CLASSROOM_CHANGED_ACTIONS = [
  "created",
  "updated",
  "renamed",
  "deleted",
] as const;

/** 课堂代码变更通知载荷(变更摘要最小集:动作 + 代码标识)。 */
export const classroomChangedDataSchema = z.object({
  action: z.enum(CLASSROOM_CHANGED_ACTIONS),
  codeId: z.string().min(1),
});
export type ClassroomChangedData = z.infer<typeof classroomChangedDataSchema>;

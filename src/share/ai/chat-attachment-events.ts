/**
 * 附件状态事件契约:附件解析发生在 Next 触发端点(非 python CUSTOM
 * 事件),解析失败的附件经 UI data part 通知前端即时标记(不入消息
 * 历史);持久状态随附件元数据落框架库,历史重放由加工层还原。
 */
import { z } from "zod";

/** UI data part 类型(AI SDK UI message stream 线上词汇,data- 前缀)。 */
export const CHAT_ATTACHMENT_STATUS_PART = "data-attachment-status";

/** 附件状态载荷(仅承载失败项;index 为消息内附件序,零基)。 */
export const chatAttachmentStatusDataSchema = z.object({
  failed: z
    .array(
      z.object({
        filename: z.string().min(1),
        index: z.number().int().min(0),
      }),
    )
    .min(1),
});
export type ChatAttachmentStatusData = z.infer<
  typeof chatAttachmentStatusDataSchema
>;

/**
 * 聊天消息读视图与 UI message 的纯转换(展示层共用):历史重放折算与
 * 消息内附件部件的展示信息提取。
 */
import type { UIMessage } from "ai";

import type { ChatMessageView } from "@/feature/chat/validation";

/** 消息内附件部件的展示信息(文件名与状态,状态缺省视为可引用)。 */
export type ChatAttachmentPart = {
  filename: string;
  status?: string;
  mediaType: string;
  url: string;
};

/** 历史视图转 UI message:附件部件折算为 FileUIPart(url 空串占位,展示
    只消费文件名与状态;状态随部件透传供失败态呈现)。 */
export function toUiMessages(views: ChatMessageView[]): UIMessage[] {
  return views.map((view) => ({
    id: view.id,
    role: view.role,
    parts: view.parts.map((part) => {
      if (part.type === "text" || part.type === "data-ask-user") {
        return part;
      }
      return {
        type: "file" as const,
        mediaType: part.mediaType,
        filename: part.filename,
        url: "",
        status: part.status,
      };
    }),
  })) as unknown as UIMessage[];
}

/** 取消息内附件部件的展示信息(文件名与状态,状态缺省视为可引用)。 */
export function attachmentPartsOf(message: UIMessage): ChatAttachmentPart[] {
  return message.parts
    .filter((part) => part.type === "file")
    .map((part) => ({
      filename: (part as { filename?: string }).filename ?? "",
      status: (part as { status?: string }).status,
      mediaType: (part as { mediaType?: string }).mediaType ?? "",
      url: (part as { url?: string }).url ?? "",
    }));
}

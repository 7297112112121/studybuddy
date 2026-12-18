"use client";

/**
 * 聊天附件装配状态机(线程输入区专用):选择逐文件校验(扩展名/数量/
 * 空文件/大小)转 dataUrl 入 chip,移除与失败附件预填重附;文案经 chat
 * 域词汇,消息流与发送编排归线程层。
 */
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { UIMessage } from "ai";

import {
  CHAT_ATTACHMENT_MAX_BYTES,
  CHAT_ATTACHMENT_MAX_COUNT,
  CHAT_ATTACHMENT_MEDIA_TYPES,
  attachmentDataUrlByteSize,
  parseAttachmentExtension,
} from "@/feature/chat/validation";
import { attachmentPartsOf } from "@/feature/chat/domain/chat-messages";

import { type PendingAttachment } from "./ChatAttachmentChips";

/** 读文件为 data URL(选择装配的转换步)。 */
function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function useChatAttachments() {
  const t = useTranslations("chat");
  const [pendingAttachments, setPendingAttachments] = useState<
    PendingAttachment[]
  >([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  /** 附件选择装配:逐文件校验(扩展名/数量/空文件/大小),合格者转
   *  dataUrl 入 chip,mediaType 由扩展名映射同源;违反呈现对应文案且
   *  不装配该文件,其余合格文件照常装配。 */
  const handleFilesSelected = (files: FileList) => {
    void (async () => {
      setAttachmentError(null);
      const accepted: PendingAttachment[] = [];
      let rejection: string | null = null;
      for (const file of Array.from(files)) {
        const extension = parseAttachmentExtension(file.name);
        if (extension === null) {
          rejection = t("error.attachmentExtension");
          continue;
        }
        if (
          pendingAttachments.length + accepted.length >=
          CHAT_ATTACHMENT_MAX_COUNT
        ) {
          rejection = t("error.attachmentTooMany");
          continue;
        }
        if (file.size === 0) {
          rejection = t("error.attachmentEmpty");
          continue;
        }
        if (file.size > CHAT_ATTACHMENT_MAX_BYTES) {
          rejection = t("error.attachmentTooLarge");
          continue;
        }
        accepted.push({
          filename: file.name,
          size: file.size,
          mediaType: CHAT_ATTACHMENT_MEDIA_TYPES[extension],
          dataUrl: await readFileDataUrl(file),
        });
      }
      if (rejection !== null) setAttachmentError(rejection);
      if (accepted.length > 0) {
        setPendingAttachments((prev) => [...prev, ...accepted]);
      }
    })();
  };

  /** 已选附件移除:从 chip 列表移除对应序号。 */
  const handleRemoveAttachment = (index: number) => {
    setAttachmentError(null);
    setPendingAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  /** 失败附件预填重附:原消息失败标记保留,可读附件折回待装配 chips,
   *  供重发整条消息。 */
  const prefillFromMessage = (message: UIMessage) => {
    setPendingAttachments(
      attachmentPartsOf(message)
        .filter((attachment) => attachment.status !== "failed")
        .filter((attachment) => attachment.url !== "")
        .map((attachment) => ({
          filename: attachment.filename,
          size: attachmentDataUrlByteSize(attachment.url),
          mediaType: attachment.mediaType,
          dataUrl: attachment.url,
        })),
    );
    setAttachmentError(null);
  };

  /** 发送落定清空:已选附件与装配错误一并复位。 */
  const clear = () => {
    setPendingAttachments([]);
    setAttachmentError(null);
  };

  return {
    pendingAttachments,
    attachmentError,
    handleFilesSelected,
    handleRemoveAttachment,
    prefillFromMessage,
    clear,
  };
}

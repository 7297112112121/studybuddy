"use client";

import { useTranslations } from "next-intl";

import type { ChatAttachmentPart } from "@/feature/chat/domain/chat-messages";

import ChatAttachmentFailed from "./ChatAttachmentFailed";
import ChatMarkdown from "./ChatMarkdown";

type ChatMessageBubbleProps = {
  isUser: boolean;
  isFailed: boolean;
  isStreamingLast: boolean;
  text: string;
  attachments: ChatAttachmentPart[];
  failedAttachments: ChatAttachmentPart[];
  onRegenerate: () => void;
  onRemoveRetry: () => void;
};

export default function ChatMessageBubble({
  isUser,
  isFailed,
  isStreamingLast,
  text,
  attachments,
  failedAttachments,
  onRegenerate,
  onRemoveRetry,
}: ChatMessageBubbleProps) {
  const t = useTranslations("chat");

  return (
    <>
      {isFailed ? (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <span aria-hidden>⚠</span>
          <span>{t("message.failed")}</span>
          <button
            type="button"
            onClick={onRegenerate}
            className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
          >
            {t("message.retry")}
          </button>
        </div>
      ) : (
        <div
          className={`relative max-w-[70%] break-words rounded-xl px-4 py-2 text-sm leading-6 ${
            isUser
              ? "whitespace-pre-wrap rounded-br-sm bg-primary text-primary-foreground"
              : "rounded-bl-sm bg-muted text-foreground"
          }`}
        >
          {isUser &&
            attachments.map((attachment, index) => (
              <span
                key={`${attachment.filename}-${index}`}
                className="mb-1 flex items-center gap-1 rounded-md bg-primary-foreground/15 px-2 py-0.5 text-xs"
              >
                <span aria-hidden>📎</span>
                <span>{attachment.filename}</span>
              </span>
            ))}
          {isUser ? text : <ChatMarkdown text={text} />}
          {isStreamingLast && (
            <span
              aria-hidden
              className="absolute bottom-2 right-3 h-4 w-2 animate-pulse bg-primary"
            />
          )}
        </div>
      )}
      {!isFailed &&
        failedAttachments.map((attachment) => (
          <ChatAttachmentFailed
            key={attachment.filename}
            filename={attachment.filename}
            message={t("attachment.failed")}
            retryLabel={t("attachment.removeRetry")}
            onRemoveRetry={onRemoveRetry}
          />
        ))}
    </>
  );
}

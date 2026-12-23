"use client";

import type { UIMessage } from "ai";

import {
  ASK_USER_PART,
  askUserDataSchema,
  type AskUserAnswers,
} from "@/share/ai/ask-user";
import { attachmentPartsOf } from "@/feature/chat/domain/chat-messages";

import ChatAskUserCard from "./ChatAskUserCard";
import ChatMessageBubble from "./ChatMessageBubble";

type ChatMessageItemProps = {
  message: UIMessage;
  isLast: boolean;
  busy: boolean;
  hasError: boolean;
  onRegenerate: () => void;
  onRemoveRetry: (messageId: string) => void;
  askUserSubmitting: boolean;
  askUserActionError: string | null;
  onAnswerAskUser: (input: {
    replyId: string;
    toolCallId: string;
    answers: AskUserAnswers;
  }) => void;
};

export default function ChatMessageItem({
  message,
  isLast,
  busy,
  hasError,
  onRegenerate,
  onRemoveRetry,
  askUserSubmitting,
  askUserActionError,
  onAnswerAskUser,
}: ChatMessageItemProps) {
  const isUser = message.role === "user";
  const text = message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
  const askUserParts = message.parts.flatMap((part) => {
    if (part.type !== ASK_USER_PART) return [];
    const parsed = askUserDataSchema.safeParse(
      (part as { data?: unknown }).data,
    );
    return parsed.success ? [parsed.data] : [];
  });
  const isFailed = !isUser && hasError && isLast;
  const isStreamingLast = !isUser && !isFailed && busy && isLast;
  const attachments = attachmentPartsOf(message);
  const failedAttachments = isUser
    ? attachments.filter((attachment) => attachment.status === "failed")
    : [];

  return (
    <div
      className={`flex flex-col gap-2 ${isUser ? "items-end" : "items-start"}`}
    >
      <ChatMessageBubble
        isUser={isUser}
        isFailed={isFailed}
        isStreamingLast={isStreamingLast}
        text={text}
        attachments={attachments}
        failedAttachments={failedAttachments}
        onRegenerate={onRegenerate}
        onRemoveRetry={() => onRemoveRetry(message.id)}
      />
      {/* 通用 AskUser 提问卡片(AXY-67):非 transient 部件留存对话流 */}
      {!isFailed &&
        askUserParts.map((data) => (
          <ChatAskUserCard
            key={data.toolCallId}
            data={data}
            submitting={askUserSubmitting}
            errorMessage={askUserActionError}
            onAnswer={onAnswerAskUser}
          />
        ))}
    </div>
  );
}

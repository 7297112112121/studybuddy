"use client";

/**
 * 聊天消息列表(纯展示):历史装载三态(装载中/失败重试/空态迎接)与
 * 双气泡消息列——assistant 经 markdown 渲染,流式末条光标、失败重试行、
 * 用户消息附件与失败附件移除重试、AskUser 提问卡片;作答动作经回调
 * 上抛,本件不持业务状态。
 */
import { useTranslations } from "next-intl";
import type { UIMessage } from "ai";

import type { AskUserAnswers } from "@/share/ai/ask-user";
import ChatMessageItem from "./ChatMessageItem";

export type ChatHistoryState = "loading" | "ready" | "failed";

type ChatMessageListProps = {
  historyState: ChatHistoryState;
  messages: UIMessage[];
  /** 消息流在途(submitted/streaming):流式末条光标判定。 */
  busy: boolean;
  /** 消息流错误在场:末条 assistant 消息呈失败重试行。 */
  hasError: boolean;
  onRetryHistory: () => void;
  onRegenerate: () => void;
  /** 失败附件移除重试:按消息 id 上抛(预填装配归线程层)。 */
  onRemoveRetry: (messageId: string) => void;
  askUserSubmitting: boolean;
  askUserActionError: string | null;
  onAnswerAskUser: (input: {
    replyId: string;
    toolCallId: string;
    answers: AskUserAnswers;
  }) => void;
};

export default function ChatMessageList({
  historyState,
  messages,
  busy,
  hasError,
  onRetryHistory,
  onRegenerate,
  onRemoveRetry,
  askUserSubmitting,
  askUserActionError,
  onAnswerAskUser,
}: ChatMessageListProps) {
  const t = useTranslations("chat");
  const lastMessageId = messages.at(-1)?.id;

  return (
    <>
      {historyState === "loading" ? (
        <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
          {t("history.loading")}
        </div>
      ) : historyState === "failed" ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <span aria-hidden>⚠</span>
            <span>{t("history.loadFailed")}</span>
            <button
              type="button"
              onClick={onRetryHistory}
              className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
            >
              {t("message.retry")}
            </button>
          </div>
          <span>{t("empty.greeting")}</span>
        </div>
      ) : messages.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
          <span className="text-2xl" aria-hidden>
            💬
          </span>
          <span>{t("empty.greeting")}</span>
        </div>
      ) : (
        messages.map((message) => (
          <ChatMessageItem
            key={message.id}
            message={message}
            isLast={message.id === lastMessageId}
            busy={busy}
            hasError={hasError}
            onRegenerate={onRegenerate}
            onRemoveRetry={onRemoveRetry}
            askUserSubmitting={askUserSubmitting}
            askUserActionError={askUserActionError}
            onAnswerAskUser={onAnswerAskUser}
          />
        ))
      )}
    </>
  );
}

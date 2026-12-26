"use client";

/**
 * 单会话聊天线程编排壳(useChat 托管消息流):页面载入拉取会话历史重放,
 * 消息列渲染归 ChatMessageList,流式 transient 事件归 chat-stream-events,
 * 附件装配归 useChatAttachments;吸底滚动——载入落定与流式更新跟随底部,
 * 用户上滑暂停跟随,滑回底部恢复;transport 指向自有触发端点,agent/会话
 * 目标逐请求附加。
 */
import { useTranslations } from "next-intl";

import {
  CHAT_ATTACHMENT_ALLOWED_EXTENSIONS,
  CHAT_TEXT_MAX,
} from "@/feature/chat/validation";

import ChatAttachmentButton from "./ChatAttachmentButton";
import ChatAttachmentChips from "./ChatAttachmentChips";
import ChatContextUsageButton from "./ChatContextUsageButton";
import ChatMessageList from "./ChatMessageList";
import { useChatThread, type ChatTarget } from "./useChatThread";

export default function ChatThread({ target }: { target: ChatTarget }) {
  const t = useTranslations("chat");
  const {
    messages,
    error,
    regenerate,
    historyState,
    retryHistory,
    askUserSubmitting,
    askUserActionError,
    handleAnswerAskUser,
    handleRemoveRetry,
    quizNotice,
    contextUsage,
    attachments,
    value,
    setValue,
    busy,
    send,
    scrollRef,
    handleScroll,
  } = useChatThread(target);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
      >
        <ChatMessageList
          historyState={historyState}
          messages={messages}
          busy={busy}
          hasError={error != null}
          onRetryHistory={retryHistory}
          onRegenerate={regenerate}
          onRemoveRetry={handleRemoveRetry}
          askUserSubmitting={askUserSubmitting}
          askUserActionError={askUserActionError}
          onAnswerAskUser={handleAnswerAskUser}
        />
      </div>
      <div className="border-t border-border p-3">
        {quizNotice && (
          <p
            className="px-1 pb-1 text-xs text-muted-foreground"
            data-testid="chat-quiz-notice"
            role="status"
          >
            {quizNotice.kind === "running"
              ? t("quiz.running", {
                  subject: quizNotice.subject,
                  chapter: quizNotice.chapter,
                })
              : t("quiz.failed", { reason: quizNotice.reason })}
          </p>
        )}
        <ChatAttachmentChips
          attachments={attachments.pendingAttachments}
          onRemove={attachments.handleRemoveAttachment}
          removeLabel={t("attachment.remove")}
        />
        {attachments.attachmentError && (
          <p className="px-1 pt-1 text-xs text-destructive">
            {attachments.attachmentError}
          </p>
        )}
        <textarea
          rows={4}
          maxLength={CHAT_TEXT_MAX}
          value={value}
          disabled={error != null}
          onChange={(event) => setValue(event.target.value)}
          placeholder={busy ? t("input.busy") : t("input.placeholder")}
          className="w-full resize-none rounded-lg border border-border bg-transparent px-4 py-2 text-sm leading-6 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
        />
        <div className="mt-2 flex items-center gap-2">
          <ChatAttachmentButton
            label={t("attachment.add")}
            accept={CHAT_ATTACHMENT_ALLOWED_EXTENSIONS.join(",")}
            disabled={busy}
            onFilesSelected={attachments.handleFilesSelected}
          />
          <ChatContextUsageButton
            usedTokens={contextUsage.usedTokens}
            contextLimit={contextUsage.contextLimit}
          />
          <span className="ml-auto text-xs text-muted-foreground">
            {value.length} / {CHAT_TEXT_MAX}
          </span>
          <button
            type="button"
            disabled={busy || value.trim().length === 0}
            onClick={send}
            className="h-10 shrink-0 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("input.send")}
          </button>
        </div>
      </div>
    </div>
  );
}

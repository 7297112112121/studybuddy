"use client";

/**
 * 聊天消息列表(纯展示):历史装载三态(装载中/失败重试/空态迎接)与
 * 双气泡消息列——assistant 经 markdown 渲染,流式末条光标、失败重试行、
 * 用户消息附件与失败附件移除重试、三类删除确认卡片(日程/计划/课堂,
 * 同形态复用);确认动作经回调上抛,本件不持业务状态。
 */
import { useTranslations } from "next-intl";
import type { UIMessage } from "ai";

import {
  CALENDAR_DELETE_CONFIRM_PART,
  type CalendarDeleteConfirmData,
} from "@/share/ai/calendar-events";
import {
  PLAN_DELETE_CONFIRM_PART,
  type PlanDeleteConfirmData,
} from "@/share/ai/plan-events";
import {
  CLASSROOM_DELETE_CONFIRM_PART,
  type ClassroomDeleteConfirmData,
} from "@/share/ai/classroom-events";
import { attachmentPartsOf } from "@/feature/chat/domain/chat-messages";

import ChatAttachmentFailed from "./ChatAttachmentFailed";
import ChatMarkdown from "./ChatMarkdown";
import RoleConfirmCard from "./RoleConfirmCard";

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
  confirmSubmitting: boolean;
  confirmActionError: string | null;
  onConfirmDelete: (requestId: string, confirmedNotice: string) => void;
  onCancelDelete: (requestId: string, cancelNotice: string) => void;
};

/** 确认卡片部件载荷提取(part.data 最小集,三类同形态)。 */
function confirmDataOf(
  message: UIMessage,
  partType: string,
): Record<string, string> | undefined {
  return (
    message.parts.find((part) => part.type === partType) as
      { data?: Record<string, string> } | undefined
  )?.data;
}

export default function ChatMessageList({
  historyState,
  messages,
  busy,
  hasError,
  onRetryHistory,
  onRegenerate,
  onRemoveRetry,
  confirmSubmitting,
  confirmActionError,
  onConfirmDelete,
  onCancelDelete,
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
        messages.map((message) => {
          const isUser = message.role === "user";
          const text = message.parts
            .map((part) => (part.type === "text" ? part.text : ""))
            .join("");
          // 三类删除确认卡片部件(非 transient,留存对话流)
          const confirmData = confirmDataOf(
            message,
            CALENDAR_DELETE_CONFIRM_PART,
          ) as (CalendarDeleteConfirmData & Record<string, string>) | undefined;
          const planConfirmData = confirmDataOf(
            message,
            PLAN_DELETE_CONFIRM_PART,
          ) as (PlanDeleteConfirmData & Record<string, string>) | undefined;
          const classroomConfirmData = confirmDataOf(
            message,
            CLASSROOM_DELETE_CONFIRM_PART,
          ) as
            (ClassroomDeleteConfirmData & Record<string, string>) | undefined;
          const isFailed = !isUser && hasError && message.id === lastMessageId;
          const isStreamingLast =
            !isUser && !isFailed && busy && message.id === lastMessageId;
          const attachments = attachmentPartsOf(message);
          const failedAttachments = isUser
            ? attachments.filter((attachment) => attachment.status === "failed")
            : [];
          return (
            <div
              key={message.id}
              className={`flex flex-col gap-2 ${
                isUser ? "items-end" : "items-start"
              }`}
            >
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
                    onRemoveRetry={() => onRemoveRetry(message.id)}
                  />
                ))}
              {/* 删除确认卡片(AC-3):目标标题只读呈现,未经确认不删除 */}
              {!isFailed && confirmData !== undefined && (
                <RoleConfirmCard
                  title={t("confirmCard.title")}
                  variant="destructive"
                  nameLabel={t("confirmCard.nameLabel")}
                  nameValue={confirmData.title}
                  nameMaxLength={50}
                  contentLabel={t("confirmCard.contentLabel")}
                  contentValue=""
                  actionError={confirmActionError}
                  submitting={confirmSubmitting}
                  confirmText={t("confirmCard.confirm")}
                  cancelText={t("confirmCard.cancel")}
                  onConfirm={() =>
                    onConfirmDelete(
                      confirmData.requestId,
                      t("confirmCard.confirmedNotice"),
                    )
                  }
                  onCancel={() =>
                    onCancelDelete(
                      confirmData.requestId,
                      t("confirmCard.cancelNotice"),
                    )
                  }
                />
              )}
              {/* 计划删除确认卡片(AC-4,同形态复用):计划名只读呈现,
                  确认标记复用 confirm-delete 域无关端点 */}
              {!isFailed && planConfirmData !== undefined && (
                <RoleConfirmCard
                  title={t("confirmCardPlan.title")}
                  variant="destructive"
                  nameLabel={t("confirmCardPlan.nameLabel")}
                  nameValue={planConfirmData.planName}
                  nameMaxLength={50}
                  contentLabel={t("confirmCard.contentLabel")}
                  contentValue=""
                  actionError={confirmActionError}
                  submitting={confirmSubmitting}
                  confirmText={t("confirmCard.confirm")}
                  cancelText={t("confirmCard.cancel")}
                  onConfirm={() =>
                    onConfirmDelete(
                      planConfirmData.requestId,
                      t("confirmCardPlan.confirmedNotice"),
                    )
                  }
                  onCancel={() =>
                    onCancelDelete(
                      planConfirmData.requestId,
                      t("confirmCardPlan.cancelNotice"),
                    )
                  }
                />
              )}
              {/* 课堂代码删除确认卡片(AXY-39,同形态复用):代码名只读呈现,
                  确认标记复用 confirm-delete 域无关端点 */}
              {!isFailed && classroomConfirmData !== undefined && (
                <RoleConfirmCard
                  title={t("confirmCardClassroom.title")}
                  variant="destructive"
                  nameLabel={t("confirmCardClassroom.nameLabel")}
                  nameValue={classroomConfirmData.codeName}
                  nameMaxLength={50}
                  contentLabel={t("confirmCard.contentLabel")}
                  contentValue=""
                  actionError={confirmActionError}
                  submitting={confirmSubmitting}
                  confirmText={t("confirmCard.confirm")}
                  cancelText={t("confirmCard.cancel")}
                  onConfirm={() =>
                    onConfirmDelete(
                      classroomConfirmData.requestId,
                      t("confirmCardClassroom.confirmedNotice"),
                    )
                  }
                  onCancel={() =>
                    onCancelDelete(
                      classroomConfirmData.requestId,
                      t("confirmCardClassroom.cancelNotice"),
                    )
                  }
                />
              )}
            </div>
          );
        })
      )}
    </>
  );
}

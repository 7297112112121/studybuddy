"use client";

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

import ChatDeleteConfirmCard from "./ChatDeleteConfirmCard";
import ChatMessageBubble from "./ChatMessageBubble";

type ChatMessageItemProps = {
  message: UIMessage;
  isLast: boolean;
  busy: boolean;
  hasError: boolean;
  onRegenerate: () => void;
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
      | { data?: Record<string, string> }
      | undefined
  )?.data;
}

export default function ChatMessageItem({
  message,
  isLast,
  busy,
  hasError,
  onRegenerate,
  onRemoveRetry,
  confirmSubmitting,
  confirmActionError,
  onConfirmDelete,
  onCancelDelete,
}: ChatMessageItemProps) {
  const isUser = message.role === "user";
  const text = message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
  // 三类删除确认卡片部件(非 transient,留存对话流)
  const confirmData = confirmDataOf(message, CALENDAR_DELETE_CONFIRM_PART) as
    | (CalendarDeleteConfirmData & Record<string, string>)
    | undefined;
  const planConfirmData = confirmDataOf(message, PLAN_DELETE_CONFIRM_PART) as
    | (PlanDeleteConfirmData & Record<string, string>)
    | undefined;
  const classroomConfirmData = confirmDataOf(
    message,
    CLASSROOM_DELETE_CONFIRM_PART,
  ) as (ClassroomDeleteConfirmData & Record<string, string>) | undefined;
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
      {/* 删除确认卡片(AC-3):目标标题只读呈现,未经确认不删除 */}
      {!isFailed && confirmData !== undefined && (
        <ChatDeleteConfirmCard
          kind="calendar"
          requestId={confirmData.requestId}
          nameValue={confirmData.title}
          actionError={confirmActionError}
          submitting={confirmSubmitting}
          onConfirmDelete={onConfirmDelete}
          onCancelDelete={onCancelDelete}
        />
      )}
      {/* 计划删除确认卡片(AC-4,同形态复用):计划名只读呈现,
          确认标记复用 confirm-delete 域无关端点 */}
      {!isFailed && planConfirmData !== undefined && (
        <ChatDeleteConfirmCard
          kind="plan"
          requestId={planConfirmData.requestId}
          nameValue={planConfirmData.planName}
          actionError={confirmActionError}
          submitting={confirmSubmitting}
          onConfirmDelete={onConfirmDelete}
          onCancelDelete={onCancelDelete}
        />
      )}
      {/* 课堂代码删除确认卡片(AXY-39,同形态复用):代码名只读呈现,
          确认标记复用 confirm-delete 域无关端点 */}
      {!isFailed && classroomConfirmData !== undefined && (
        <ChatDeleteConfirmCard
          kind="classroom"
          requestId={classroomConfirmData.requestId}
          nameValue={classroomConfirmData.codeName}
          actionError={confirmActionError}
          submitting={confirmSubmitting}
          onConfirmDelete={onConfirmDelete}
          onCancelDelete={onCancelDelete}
        />
      )}
    </div>
  );
}

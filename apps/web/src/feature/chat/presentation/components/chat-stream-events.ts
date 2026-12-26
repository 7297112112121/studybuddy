/**
 * 聊天流 transient 事件处理(useChat onData 消费面):日程/出题/计划/
 * 课堂变更事件驱动同屏对应域整取,出题开始/未完成呈对话内状态提示,
 * 附件失败状态回写末条用户消息的附件部件;事件均不入消息历史。
 */
import type { UIMessage } from "ai";

import {
  QUIZ_CHANGED_PART,
  QUIZ_FAILED_PART,
  QUIZ_STARTED_PART,
  quizFailedDataSchema,
  quizStartedDataSchema,
} from "@/share/ai/bank-events";
import { CALENDAR_CHANGED_PART } from "@/share/ai/calendar-events";
import { PLAN_CHANGED_PART } from "@/share/ai/plan-events";
import {
  CLASSROOM_CHANGED_PART,
  type ClassroomChangedData,
} from "@/share/ai/classroom-events";
import {
  CHAT_ATTACHMENT_STATUS_PART,
  chatAttachmentStatusDataSchema,
} from "@/share/ai/chat-attachment-events";
import {
  CHAT_CONTEXT_USAGE_PART,
  chatContextUsageDataSchema,
} from "@/share/ai/chat-context-usage-events";
import { useCalendarStore } from "@/feature/calendar/presentation/store";
import { useBankStore } from "@/feature/bank/presentation/store";
import { usePlanStore } from "@/feature/plan/presentation/store";
import { useClassroomStore } from "@/feature/classroom/presentation/store";

/** 对话内出题状态提示:开始承载目标科目章节,未完成承载原因。 */
export type QuizNotice =
  | { kind: "running"; subject: string; chapter: string }
  | { kind: "failed"; reason: string }
  | null;

export type ChatStreamEvents = {
  /** 注入消息流写回(useChat 返回物,线程层首帧后经 effect 绑定)。 */
  bindSetMessages: (
    setMessages: (updater: (prev: UIMessage[]) => UIMessage[]) => void,
  ) => void;
  /** useChat onData 消费入口。 */
  onData: (part: { type: string; data?: unknown }) => void;
};

/** 组装聊天流事件消费器:闭包自持写回绑定(经 bindSetMessages 注入,
    事件期可达),store 经 getState 直取,不自持 React 状态。 */
export function createChatStreamEvents(input: {
  setQuizNotice: (notice: QuizNotice) => void;
  setContextUsage: (usage: {
    usedTokens: number;
    contextLimit: number | null;
  }) => void;
}): ChatStreamEvents {
  const { setQuizNotice, setContextUsage } = input;
  let setMessages:
    | ((updater: (prev: UIMessage[]) => UIMessage[]) => void)
    | null = null;
  return {
    bindSetMessages: (fn) => {
      setMessages = fn;
    },
    onData: (part) => {
      // 日程变更事件(transient):同屏日历整域重取,不入消息历史
      if (part.type === CALENDAR_CHANGED_PART) {
        void useCalendarStore.getState().invalidateAll();
      }
      // 出题变更事件(transient):同屏题库整域重取,不入消息历史
      if (part.type === QUIZ_CHANGED_PART) {
        void useBankStore.getState().invalidateAll();
        setQuizNotice(null);
      }
      // 出题开始/未完成(transient):对话内状态提示,完成或再次开始时
      // 置换;载荷 schema 复验,解析失败静默忽略(提示非关键路径)
      if (part.type === QUIZ_STARTED_PART) {
        const data = quizStartedDataSchema.safeParse(part.data);
        if (data.success) {
          setQuizNotice({
            kind: "running",
            subject: data.data.subject,
            chapter: data.data.chapter,
          });
        }
      }
      if (part.type === QUIZ_FAILED_PART) {
        const data = quizFailedDataSchema.safeParse(part.data);
        if (data.success) {
          setQuizNotice({ kind: "failed", reason: data.data.reason });
        }
      }
      // 计划变更事件(transient):同屏计划视图整域重取(AXY-41);归属
      // 动作(entryId 非空,收纳/移出/计划内新建)对日历域亦为新条目或
      // 归属变化,追加日历整域失效——周视图即时去陈旧,整域重取幂等
      // (开发者裁定小修正,2026-12-14)
      if (part.type === PLAN_CHANGED_PART) {
        void usePlanStore.getState().invalidateAll();
        const data = part.data as { entryId?: string | null } | undefined;
        if (data?.entryId) {
          void useCalendarStore.getState().invalidateAll();
        }
      }
      // 课堂代码变更事件(transient,AXY-39):同屏课堂视图整域重取;
      // created 自动打开与 deleted 回落编排内化 classroom store
      if (part.type === CLASSROOM_CHANGED_PART) {
        const data = part.data as ClassroomChangedData | undefined;
        if (data) {
          void useClassroomStore.getState().onClassroomChanged(data);
        }
      }
      // 上下文用量(transient,USER-1):增量累计后的真值,气泡即时更新;
      // 载荷 schema 复验,解析失败静默忽略(非关键路径)
      if (part.type === CHAT_CONTEXT_USAGE_PART) {
        const usage = chatContextUsageDataSchema.safeParse(part.data);
        if (usage.success) {
          setContextUsage({
            usedTokens: usage.data.usedTokens,
            contextLimit: usage.data.contextLimit,
          });
        }
      }
      // 附件失败状态(transient):对应附件部件标记失败态,失败提示
      // 与移除重试入口随消息气泡呈现
      if (part.type === CHAT_ATTACHMENT_STATUS_PART) {
        const status = chatAttachmentStatusDataSchema.safeParse(part.data);
        // 写回未绑定(useChat 返回物未挂载)时事件无从落位,静默丢弃
        if (!status.success || setMessages === null) return;
        setMessages((prev) => {
          let lastUserIndex = -1;
          for (let i = prev.length - 1; i >= 0; i--) {
            if (prev[i]!.role === "user") {
              lastUserIndex = i;
              break;
            }
          }
          if (lastUserIndex < 0) return prev;
          const message = prev[lastUserIndex]!;
          let fileIndex = -1;
          const parts = message.parts.map((p) => {
            if (p.type !== "file") return p;
            fileIndex += 1;
            const hit = status.data.failed.some(
              (entry) =>
                entry.index === fileIndex &&
                entry.filename ===
                  ((p as { filename?: string }).filename ?? ""),
            );
            return hit ? ({ ...p, status: "failed" } as typeof p) : p;
          });
          const next = [...prev];
          next[lastUserIndex] = { ...message, parts };
          return next;
        });
      }
    },
  };
}

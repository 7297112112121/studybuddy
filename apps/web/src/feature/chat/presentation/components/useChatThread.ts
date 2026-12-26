"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useTranslations } from "next-intl";

import { API_ROUTES } from "@/config/routes";
import { useClassroomStore } from "@/feature/classroom/presentation/store";
import { fetchChatInterrupt, fetchChatMessages } from "@/feature/chat/requests";
import { useApiFailureHandler } from "@/share/api/contract";
import { toUiMessages } from "@/feature/chat/domain/chat-messages";
import {
  ASK_USER_PART,
  askUserDataSchema,
  type AskUserAnswers,
  type AskUserData,
} from "@/share/ai/ask-user";

import type { ChatHistoryState } from "./ChatMessageList";
import { createChatStreamEvents, type QuizNotice } from "./chat-stream-events";
import { useChatAttachments } from "./useChatAttachments";

export type ChatTarget = { agentId: string; sessionId: string };

/** 会话上下文用量(USER-1):累计消耗 + 绑定模型上下文上限(null=未登记)。 */
export type ChatContextUsageState = {
  usedTokens: number;
  contextLimit: number | null;
};

/** 吸底判定:滚动距底小于该像素视为在底部。 */
const PINNED_GAP = 40;

type AskUserAnswerInput = {
  replyId: string;
  toolCallId: string;
  answers: AskUserAnswers;
};

/** 找出消息流中指定 toolCallId 的 AskUser 卡片数据。 */
function findAskUserData(
  messages: Array<{ parts: Array<{ type: string; data?: unknown }> }>,
  toolCallId: string,
): AskUserData | null {
  let found: AskUserData | null = null;
  for (const message of messages) {
    for (const part of message.parts) {
      if (part.type !== ASK_USER_PART) continue;
      const parsed = askUserDataSchema.safeParse(part.data);
      if (parsed.success && parsed.data.toolCallId === toolCallId) {
        found = parsed.data;
      }
    }
  }
  return found;
}

/** 更新消息流中某张 AskUser 卡片的 data(完整 data 替换)。 */
function patchAskUserData(
  prev: Array<{
    id: string;
    role: string;
    parts: Array<Record<string, unknown>>;
  }>,
  toolCallIds: Set<string>,
  patch: (data: AskUserData) => AskUserData,
) {
  return prev.map((message) => ({
    ...message,
    parts: message.parts.map((part) => {
      if (part.type !== ASK_USER_PART) return part;
      const parsed = askUserDataSchema.safeParse(part.data);
      if (!parsed.success || !toolCallIds.has(parsed.data.toolCallId)) {
        return part;
      }
      return { ...part, data: patch(parsed.data) };
    }),
  }));
}

/** 稍后作答摘要文本:前缀 + 逐题「题干: 选项/其他」。 */
function deferredAnswerText(prefix: string, answers: AskUserAnswers): string {
  const lines = answers.map((answer) => {
    const values = [
      ...answer.selected,
      ...(answer.other ? [answer.other] : []),
    ];
    return `${answer.question}: ${values.join(", ")}`;
  });
  return `${prefix}\n${lines.join("\n")}`;
}

export function useChatThread(target: ChatTarget) {
  const t = useTranslations("chat");
  // transport 会话级稳定(useMemo):useChat 重建面收敛,事件消费扩展后
  // 不因每渲染新建 transport 放大重挂载;活跃 AskUser 答案走独立端点
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: ({
          id,
          messages,
          body,
          trigger,
          messageId,
        }) => {
          const payload = (body ?? {}) as Record<string, unknown>;
          if (
            payload.askUserAnswer !== null &&
            typeof payload.askUserAnswer === "object"
          ) {
            const askUserAnswer = payload.askUserAnswer as AskUserAnswerInput;
            return {
              api: API_ROUTES.chatAskUser,
              body: {
                agentId: payload.agentId,
                sessionId: payload.sessionId,
                replyId: askUserAnswer.replyId,
                toolCallId: askUserAnswer.toolCallId,
                answers: askUserAnswer.answers,
              },
            };
          }
          return {
            api: "/api/chat",
            body: { ...payload, id, messages, trigger, messageId },
          };
        },
      }),
    [],
  );
  const [value, setValue] = useState("");
  const [historyState, setHistoryState] = useState<ChatHistoryState>("loading");
  const [pinned, setPinned] = useState(true);
  const [askUserSubmitting, setAskUserSubmitting] = useState(false);
  const [askUserActionError, setAskUserActionError] = useState<string | null>(
    null,
  );
  const [quizNotice, setQuizNotice] = useState<QuizNotice>(null);
  const [contextUsage, setContextUsage] = useState<ChatContextUsageState>({
    usedTokens: 0,
    contextLimit: null,
  });
  const attachments = useChatAttachments();
  const handleApiFailure = useApiFailureHandler();
  const historyLoadSeq = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  // 流式事件消费器(自持闭包,与渲染解耦):消息写回早于 useChat 返回物,
  // 首帧后经 effect 绑定,附件失败状态写回随之可达
  const streamEvents = useMemo(
    () => createChatStreamEvents({ setQuizNotice, setContextUsage }),
    [],
  );

  const { messages, sendMessage, setMessages, status, error, regenerate } =
    useChat({
      transport,
      onData: streamEvents.onData,
    });

  useEffect(() => {
    streamEvents.bindSetMessages(setMessages);
  }, [streamEvents, setMessages]);

  const loadHistory = useCallback(() => {
    const seq = ++historyLoadSeq.current;
    void fetchChatMessages(target.agentId, target.sessionId).then((result) => {
      if (seq !== historyLoadSeq.current) return;
      if (!result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setHistoryState("failed"),
        });
        return;
      }
      setMessages(toUiMessages(result.data.messages));
      setContextUsage({
        usedTokens: result.data.usage.usedTokens,
        contextLimit: result.data.contextLimit,
      });
      setHistoryState("ready");
    });
  }, [target, setMessages, handleApiFailure]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setPinned(el.scrollHeight - el.scrollTop - el.clientHeight < PINNED_GAP);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !pinned) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, historyState, pinned]);

  const retryHistory = () => {
    setHistoryState("loading");
    loadHistory();
  };

  /** AskUser 卡片作答:活跃卡走 ask-user 续流(不新增 user 气泡);
   *  待稍后作答卡作为新消息携带答案 metadata,成功后本地置已作答。 */
  const handleAnswerAskUser = useCallback(
    (input: AskUserAnswerInput) => {
      void (async () => {
        const data = findAskUserData(
          messages as Array<{
            parts: Array<{ type: string; data?: unknown }>;
          }>,
          input.toolCallId,
        );
        if (data === null || data.status === "answered") return;
        setAskUserSubmitting(true);
        setAskUserActionError(null);
        try {
          if (data.status === "pending") {
            await sendMessage(undefined, {
              body: {
                agentId: target.agentId,
                sessionId: target.sessionId,
                askUserAnswer: {
                  replyId: input.replyId,
                  toolCallId: input.toolCallId,
                  answers: input.answers,
                },
              },
            });
          } else {
            const text = deferredAnswerText(
              t("askUser.deferredAnswerPrefix"),
              input.answers,
            );
            await sendMessage(
              { text },
              {
                body: {
                  agentId: target.agentId,
                  sessionId: target.sessionId,
                  deferredAskUserAnswer: {
                    replyId: input.replyId,
                    toolCallId: input.toolCallId,
                    answers: input.answers,
                  },
                },
              },
            );
            const ids = new Set([input.toolCallId]);
            setMessages(
              (prev) =>
                patchAskUserData(
                  prev as Array<{
                    id: string;
                    role: string;
                    parts: Array<Record<string, unknown>>;
                  }>,
                  ids,
                  (current) => ({
                    ...current,
                    status: "answered",
                    answers: input.answers,
                  }),
                ) as typeof prev,
            );
          }
        } catch {
          setAskUserActionError(t("askUser.submitFailed"));
        } finally {
          setAskUserSubmitting(false);
        }
      })();
    },
    [messages, sendMessage, setMessages, t, target.agentId, target.sessionId],
  );

  /** 失败附件移除重试:定位原消息交附件装配预填,重发整条消息。 */
  const handleRemoveRetry = (messageId: string) => {
    const message = messages.find((item) => item.id === messageId);
    if (message) {
      attachments.prefillFromMessage(message);
    }
  };

  const busy = status === "submitted" || status === "streaming";
  const send = async () => {
    const text = value.trim();
    if (text.length === 0 || busy) return;
    // 存在待作答 AskUser 卡片:先中断挂起回合(D-04/BR-09);中断失败
    // 不发送新消息,卡片保留并呈提示,可重试
    const pendingIds = (
      messages as Array<{ parts: Array<{ type: string; data?: unknown }> }>
    )
      .flatMap((message) => message.parts)
      .filter((part) => part.type === ASK_USER_PART)
      .flatMap((part) => {
        const parsed = askUserDataSchema.safeParse(part.data);
        return parsed.success && parsed.data.status === "pending"
          ? [parsed.data.toolCallId]
          : [];
      });
    if (pendingIds.length > 0) {
      const interrupted = await fetchChatInterrupt(
        target.agentId,
        target.sessionId,
      );
      if (!interrupted.ok) {
        setAskUserActionError(t("askUser.interruptFailed"));
        return;
      }
      if (interrupted.data.interrupted) {
        const ids = new Set(
          interrupted.data.toolCallIds.length > 0
            ? interrupted.data.toolCallIds
            : pendingIds,
        );
        setMessages(
          (prev) =>
            patchAskUserData(
              prev as Array<{
                id: string;
                role: string;
                parts: Array<Record<string, unknown>>;
              }>,
              ids,
              (current) => ({
                ...current,
                status:
                  current.status === "pending" ? "deferred" : current.status,
                answers: current.status === "pending" ? null : current.answers,
              }),
            ) as typeof prev,
        );
      }
    }
    setAskUserActionError(null);
    // 课堂代码未保存修改先静默入库(BR-10,U-2-1a):best-effort,失败由
    // store 内化不阻塞对话轮(TR-04);AI 读写基于入库最新内容
    await useClassroomStore.getState().flushForAiRound();
    const files = attachments.pendingAttachments.map((attachment) => ({
      type: "file" as const,
      mediaType: attachment.mediaType,
      filename: attachment.filename,
      url: attachment.dataUrl,
    }));
    void sendMessage(files.length > 0 ? { text, files } : { text }, {
      body: { agentId: target.agentId, sessionId: target.sessionId },
    });
    setValue("");
    attachments.clear();
  };

  return {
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
  };
}

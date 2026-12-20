"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useTranslations } from "next-intl";

import { confirmCalendarDelete } from "@/feature/calendar/requests";
import { useClassroomStore } from "@/feature/classroom/presentation/store";
import { fetchChatMessages } from "@/feature/chat/requests";
import { useApiFailureHandler } from "@/share/api/contract";
import { toUiMessages } from "@/feature/chat/domain/chat-messages";

import type { ChatHistoryState } from "./ChatMessageList";
import { createChatStreamEvents, type QuizNotice } from "./chat-stream-events";
import { useChatAttachments } from "./useChatAttachments";

export type ChatTarget = { agentId: string; sessionId: string };

/** 吸底判定:滚动距底小于该像素视为在底部。 */
const PINNED_GAP = 40;

export function useChatThread(target: ChatTarget) {
  const t = useTranslations("chat");
  // transport 会话级稳定(useMemo):useChat 重建面收敛,事件消费扩展后
  // 不因每渲染新建 transport 放大重挂载
  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/chat" }),
    [],
  );
  const [value, setValue] = useState("");
  const [historyState, setHistoryState] = useState<ChatHistoryState>("loading");
  const [pinned, setPinned] = useState(true);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmActionError, setConfirmActionError] = useState<string | null>(
    null,
  );
  const [quizNotice, setQuizNotice] = useState<QuizNotice>(null);
  const attachments = useChatAttachments();
  const handleApiFailure = useApiFailureHandler();
  const historyLoadSeq = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  // 流式事件消费器(自持闭包,与渲染解耦):消息写回早于 useChat 返回物,
  // 首帧后经 effect 绑定,附件失败状态写回随之可达
  const streamEvents = useMemo(
    () => createChatStreamEvents({ setQuizNotice }),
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
      setMessages(toUiMessages(result.data));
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

  /** 确认点击:先标记确认(本人会话),成功后 sendMessage 通知 AI 继续执行
   *  删除段(通知文本随卡片域词汇);标记失败(缺失/过期)呈失效文案。 */
  const handleConfirmDelete = (requestId: string, confirmedNotice: string) => {
    void (async () => {
      setConfirmSubmitting(true);
      setConfirmActionError(null);
      const result = await confirmCalendarDelete(requestId);
      setConfirmSubmitting(false);
      if (!result.ok) {
        await handleApiFailure(result, {
          onFailure: () => setConfirmActionError(t("confirmCard.expired")),
        });
        return;
      }
      sendMessage(
        { text: confirmedNotice },
        { body: { agentId: target.agentId, sessionId: target.sessionId } },
      );
    })();
  };

  /** 取消点击:仅 sendMessage 通知 AI(未删除),不调标记接口(通知文本随
   *  卡片域词汇)。 */
  const handleCancelDelete = (requestId: string, cancelNotice: string) => {
    void requestId;
    sendMessage(
      { text: cancelNotice },
      { body: { agentId: target.agentId, sessionId: target.sessionId } },
    );
  };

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
    confirmSubmitting,
    confirmActionError,
    handleConfirmDelete,
    handleCancelDelete,
    handleRemoveRetry,
    quizNotice,
    attachments,
    value,
    setValue,
    busy,
    send,
    scrollRef,
    handleScroll,
  };
}

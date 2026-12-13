"use client";

/**
 * 单会话聊天线程(useChat 托管消息流):页面载入拉取会话历史重放,
 * 双气泡消息列(assistant 经 markdown 渲染)、流式光标、失败重试行与
 * 输入区;消息列吸底滚动——载入落定与流式更新跟随底部,用户上滑暂停
 * 跟随,滑回底部恢复;transport 指向自有触发端点,agent/会话目标逐
 * 请求附加。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useTranslations } from "next-intl";

import {
  CALENDAR_CHANGED_PART,
  CALENDAR_DELETE_CONFIRM_PART,
  type CalendarDeleteConfirmData,
} from "@/share/ai/calendar-events";
import { confirmCalendarDelete } from "@/feature/calendar/requests";
import { useCalendarStore } from "@/feature/calendar/presentation/store";
import { fetchChatMessages } from "@/feature/chat/requests";
import { useApiFailureHandler } from "@/share/api/contract";
import { CHAT_TEXT_MAX } from "@/feature/chat/validation";

import ChatMarkdown from "./ChatMarkdown";
import RoleConfirmCard from "./RoleConfirmCard";

type ChatTarget = { agentId: string; sessionId: string };

type HistoryState = "loading" | "ready" | "failed";

/** 吸底判定:滚动距底小于该像素视为在底部。 */
const PINNED_GAP = 40;

export default function ChatThread({ target }: { target: ChatTarget }) {
  const t = useTranslations("chat");
  // transport 会话级稳定(useMemo):useChat 重建面收敛,事件消费扩展后
  // 不因每渲染新建 transport 放大重挂载
  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/chat" }),
    [],
  );
  const [value, setValue] = useState("");
  const [historyState, setHistoryState] = useState<HistoryState>("loading");
  const [pinned, setPinned] = useState(true);
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmActionError, setConfirmActionError] = useState<string | null>(
    null,
  );
  const handleApiFailure = useApiFailureHandler();
  const historyLoadSeq = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { messages, sendMessage, setMessages, status, error, regenerate } =
    useChat({
      transport,
      onData: (part: { type: string }) => {
        // 日程变更事件(transient):同屏日历整域重取,不入消息历史
        if (part.type === CALENDAR_CHANGED_PART) {
          void useCalendarStore.getState().invalidateAll();
        }
      },
    });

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
      setMessages(result.data);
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
   *  删除段;标记失败(缺失/过期)呈失效文案。 */
  const handleConfirmDelete = (requestId: string) => {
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
        { text: t("confirmCard.confirmedNotice") },
        { body: { agentId: target.agentId, sessionId: target.sessionId } },
      );
    })();
  };

  /** 取消点击:仅 sendMessage 通知 AI(未删除),不调标记接口。 */
  const handleCancelDelete = (requestId: string) => {
    void requestId;
    sendMessage(
      { text: t("confirmCard.cancelNotice") },
      { body: { agentId: target.agentId, sessionId: target.sessionId } },
    );
  };

  const busy = status === "submitted" || status === "streaming";
  const lastMessageId = messages.at(-1)?.id;
  const send = () => {
    const text = value.trim();
    if (text.length === 0 || busy) return;
    void sendMessage(
      { text },
      { body: { agentId: target.agentId, sessionId: target.sessionId } },
    );
    setValue("");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
      >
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
                onClick={retryHistory}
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
            // 确认卡片部件(非 transient,留存对话流):载荷最小集
            const confirmData = (
              message.parts.find(
                (part) => part.type === CALENDAR_DELETE_CONFIRM_PART,
              ) as { data?: unknown } | undefined
            )?.data as CalendarDeleteConfirmData | undefined;
            const isFailed =
              !isUser && error != null && message.id === lastMessageId;
            const isStreamingLast =
              !isUser && !isFailed && busy && message.id === lastMessageId;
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
                      onClick={() => regenerate()}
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
                    {isUser ? text : <ChatMarkdown text={text} />}
                    {isStreamingLast && (
                      <span
                        aria-hidden
                        className="absolute bottom-2 right-3 h-4 w-2 animate-pulse bg-primary"
                      />
                    )}
                  </div>
                )}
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
                    onConfirm={() => handleConfirmDelete(confirmData.requestId)}
                    onCancel={() => handleCancelDelete(confirmData.requestId)}
                  />
                )}
              </div>
            );
          })
        )}
      </div>
      <div className="border-t border-border p-3">
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            maxLength={CHAT_TEXT_MAX}
            value={value}
            disabled={error != null}
            onChange={(event) => setValue(event.target.value)}
            placeholder={busy ? t("input.busy") : t("input.placeholder")}
            className="min-w-0 flex-1 resize-none rounded-lg border border-border bg-transparent px-4 py-2 text-sm leading-6 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
          />
          <button
            type="button"
            disabled={busy || value.trim().length === 0}
            onClick={send}
            className="h-10 shrink-0 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("input.send")}
          </button>
        </div>
        <div className="mt-2 flex h-4 items-center justify-end text-xs text-muted-foreground">
          {value.length} / {CHAT_TEXT_MAX}
        </div>
      </div>
    </div>
  );
}

"use client";

/**
 * 单会话聊天线程(useChat 托管消息流):页面载入拉取会话历史重放,
 * 双气泡消息列、流式光标、失败重试行与输入区;transport 指向自有触发
 * 端点,agent/会话目标逐请求附加。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useTranslations } from "next-intl";

import { fetchChatMessages } from "@/api/chat";
import { useApiFailureHandler } from "@/api/contract";
import { CHAT_TEXT_MAX } from "@/validation/chat";

type ChatTarget = { agentId: string; sessionId: string };

type HistoryState = "loading" | "ready" | "failed";

export default function ChatThread({ target }: { target: ChatTarget }) {
  const t = useTranslations("chat");
  const { messages, sendMessage, setMessages, status, error, regenerate } =
    useChat({
      transport: new DefaultChatTransport({ api: "/api/chat" }),
    });
  const [value, setValue] = useState("");
  const [historyState, setHistoryState] = useState<HistoryState>("loading");
  const handleApiFailure = useApiFailureHandler();
  const historyLoadSeq = useRef(0);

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

  const retryHistory = () => {
    setHistoryState("loading");
    loadHistory();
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
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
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
            const isFailed =
              !isUser && error != null && message.id === lastMessageId;
            const isStreamingLast =
              !isUser && !isFailed && busy && message.id === lastMessageId;
            return (
              <div
                key={message.id}
                className={isUser ? "flex justify-end" : "flex justify-start"}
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
                    className={`max-w-[70%] whitespace-pre-wrap break-words rounded-xl px-4 py-2 text-sm leading-6 ${
                      isUser
                        ? "rounded-br-sm bg-primary text-primary-foreground"
                        : "rounded-bl-sm bg-muted text-foreground"
                    }`}
                  >
                    {text}
                    {isStreamingLast && (
                      <span
                        aria-hidden
                        className="ml-1 inline-block h-4 w-2 animate-pulse bg-primary align-middle"
                      />
                    )}
                  </div>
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

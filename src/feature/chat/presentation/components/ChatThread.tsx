"use client";

/**
 * 单会话聊天线程(useChat 托管消息流):页面载入拉取会话历史重放,
 * 双气泡消息列(assistant 经 markdown 渲染)、流式光标、失败重试行与
 * 输入区;消息列吸底滚动——载入落定与流式更新跟随底部,用户上滑暂停
 * 跟随,滑回底部恢复;transport 指向自有触发端点,agent/会话目标逐
 * 请求附加。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useTranslations } from "next-intl";
import Markdown, { type Components } from "react-markdown";

import { fetchChatMessages } from "@/feature/chat/api";
import { useApiFailureHandler } from "@/share/api/contract";
import { CHAT_TEXT_MAX } from "@/feature/chat/validation";

type ChatTarget = { agentId: string; sessionId: string };

type HistoryState = "loading" | "ready" | "failed";

/** 吸底判定:滚动距底小于该像素视为在底部。 */
const PINNED_GAP = 40;

/** assistant 气泡 markdown 元素映射:气泡内小字号文本的轻量排版。 */
const markdownComponents: Components = {
  p: ({ children }) => <p className="my-2 first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => (
    <ul className="my-2 list-disc pl-5 last:mb-0">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 list-decimal pl-5 last:mb-0">{children}</ol>
  ),
  li: ({ children }) => <li className="my-1 leading-6">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  h1: ({ children }) => (
    <h1 className="my-2 text-base font-semibold first:mt-0">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="my-2 text-base font-semibold first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="my-2 text-sm font-semibold first:mt-0">{children}</h3>
  ),
  code: ({ children }) => (
    <code className="rounded bg-foreground/10 px-1 py-0.5 font-mono text-[0.85em]">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-lg bg-foreground/10 p-3 font-mono text-xs leading-5 [&_code]:rounded-none [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[1em]">
      {children}
    </pre>
  ),
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-primary underline underline-offset-2"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-border pl-3 text-muted-foreground">
      {children}
    </blockquote>
  ),
};

/** 确认卡会话内暂存(意向 · 待确认):draft=初稿确认(可编辑)、
    restate=修改复述确认、delete=删除复述确认;positionId/name/prompt
    为意向内容。数据源待对齐:python 管家初稿结构化 data part 未实装,
    未产出前支持手动填写兜底。 */
type ConfirmCardState = {
  kind: "draft" | "restate" | "delete";
  positionId: string;
  name: string;
  prompt: string;
};

export default function ChatThread({ target }: { target: ChatTarget }) {
  const t = useTranslations("chat");
  const { messages, sendMessage, setMessages, status, error, regenerate } =
    useChat({
      transport: new DefaultChatTransport({ api: "/api/chat" }),
    });
  const [value, setValue] = useState("");
  const [historyState, setHistoryState] = useState<HistoryState>("loading");
  const [pinned, setPinned] = useState(true);
  // 确认卡挂接点:意向 · 待确认状态(同一时刻至多一张卡)
  const [confirmCard, setConfirmCard] = useState<ConfirmCardState | null>(null);
  // TODO(实现轨): 消息流消费管家初稿/复述/删除意向写入 setConfirmCard,
  //   管家消息旁渲染 RoleConfirmCard(卡片进入/消散动画编排在此层);
  //   确认经 useChatStore 的 submitUserRoleDraft/updateUserRole/
  //   deleteUserRole,失败经 actionError 呈现 BR-07 文案(chat.error.
  //   userRoleActionFailed),校验失败经 nameError/contentError 呈现
  //   BR-01/BR-02 文案(chat.error.userRoleNameLength/userRolePromptLength);
  //   成功后消散卡片并刷新角色列表
  void confirmCard;
  void setConfirmCard;
  const handleApiFailure = useApiFailureHandler();
  const historyLoadSeq = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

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
                    className={`relative max-w-[70%] break-words rounded-xl px-4 py-2 text-sm leading-6 ${
                      isUser
                        ? "whitespace-pre-wrap rounded-br-sm bg-primary text-primary-foreground"
                        : "rounded-bl-sm bg-muted text-foreground"
                    }`}
                  >
                    {isUser ? (
                      text
                    ) : (
                      <Markdown components={markdownComponents}>
                        {text}
                      </Markdown>
                    )}
                    {isStreamingLast && (
                      <span
                        aria-hidden
                        className="absolute bottom-2 right-3 h-4 w-2 animate-pulse bg-primary"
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

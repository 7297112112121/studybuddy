"use client";

/**
 * AI 伙伴聊天轨组合层:首轮装载 agent/会话列表(订阅 chat store),会话
 * 选择器定目标,选中会话挂聊天线程;装载失败经失败分支策略呈现重试行。
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { useApiFailureHandler } from "@/api/contract";
import { useChatStore } from "@/stores/chat";

import ChatThread from "./ChatThread";
import SessionSelector from "./SessionSelector";

export default function ChatRail() {
  const t = useTranslations("chat");
  const sessions = useChatStore((state) => state.sessions);
  const target = useChatStore((state) => state.target);
  const loaded = useChatStore((state) => state.loaded);
  const loadSessions = useChatStore((state) => state.loadSessions);
  const selectTarget = useChatStore((state) => state.selectTarget);
  const createSession = useChatStore((state) => state.createSession);
  const handleApiFailure = useApiFailureHandler();
  const [loadFailed, setLoadFailed] = useState(false);
  const [createError, setCreateError] = useState(false);

  useEffect(() => {
    void loadSessions().then((result) => {
      if (result && !result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setLoadFailed(true),
        });
      }
    });
  }, [loadSessions, handleApiFailure]);

  const reload = () => {
    setLoadFailed(false);
    void loadSessions().then((result) => {
      if (result && !result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setLoadFailed(true),
        });
      }
    });
  };

  const handleCreate = () => {
    setCreateError(false);
    void createSession().then((result) => {
      if (result && !result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setCreateError(true),
        });
      }
    });
  };

  // 新建会话入口:正常态在选择器上方,空态作为唯一出路伴随引导文案
  const createEntry = (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={handleCreate}
        className="h-9 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
      >
        {t("selector.create")}
      </button>
      {createError && (
        <p className="text-xs text-destructive">{t("selector.createFailed")}</p>
      )}
    </div>
  );

  if (loadFailed) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-sm text-muted-foreground">
        <span>{t("selector.loadFailed")}</span>
        <button
          type="button"
          onClick={reload}
          className="rounded-lg border border-border px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-accent"
        >
          {t("message.retry")}
        </button>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
        {t("empty.loading")}
      </div>
    );
  }
  if (sessions.length === 0 || target === null) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center text-sm text-muted-foreground">
        <span>{t("empty.noSession")}</span>
        {createEntry}
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      {createEntry}
      <SessionSelector
        sessions={sessions}
        selectedSessionId={target.sessionId}
        onSelect={(sessionId) =>
          selectTarget({ agentId: target.agentId, sessionId })
        }
      />
      <ChatThread key={target.sessionId} target={target} />
    </div>
  );
}

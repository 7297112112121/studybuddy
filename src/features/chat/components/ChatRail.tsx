"use client";

/**
 * AI 伙伴聊天轨组合层:首轮装载 agent 清单(订阅 chat store),agent 下拉
 * 定目标,选中 agent 挂聊天线程;装载与自动建会话失败经失败分支策略呈现
 * 重试行。
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { useApiFailureHandler } from "@/api/contract";
import { useChatStore } from "@/stores/chat";

import AgentSelector from "./AgentSelector";
import ChatThread from "./ChatThread";

export default function ChatRail() {
  const t = useTranslations("chat");
  const agents = useChatStore((state) => state.agents);
  const selectedAgentId = useChatStore((state) => state.selectedAgentId);
  const target = useChatStore((state) => state.target);
  const loaded = useChatStore((state) => state.loaded);
  const loadAgents = useChatStore((state) => state.loadAgents);
  const selectAgent = useChatStore((state) => state.selectAgent);
  const handleApiFailure = useApiFailureHandler();
  const [loadFailed, setLoadFailed] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);

  useEffect(() => {
    void loadAgents().then((result) => {
      if (result && !result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setLoadFailed(true),
        });
      }
    });
  }, [loadAgents, handleApiFailure]);

  const reload = () => {
    setLoadFailed(false);
    void loadAgents().then((result) => {
      if (result && !result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setLoadFailed(true),
        });
      }
    });
  };

  const handleSelect = (agentId: string) => {
    setCreateFailed(false);
    void selectAgent(agentId).then((result) => {
      if (result && !result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setCreateFailed(true),
        });
      }
    });
  };

  const retryEntry = (label: string, onRetry: () => void) => (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-sm text-muted-foreground">
      <span>{label}</span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-lg border border-border px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-accent"
      >
        {t("message.retry")}
      </button>
    </div>
  );

  if (loadFailed) {
    return retryEntry(t("agent.loadFailed"), reload);
  }
  if (!loaded) {
    return (
      <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
        {t("empty.loading")}
      </div>
    );
  }
  if (agents.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
        {t("empty.noAgent")}
      </div>
    );
  }
  if (createFailed) {
    return retryEntry(t("agent.createFailed"), () =>
      handleSelect(selectedAgentId ?? ""),
    );
  }
  if (target === null) {
    return (
      <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
        {t("empty.loading")}
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      <AgentSelector
        agents={agents}
        selectedAgentId={selectedAgentId}
        onSelect={handleSelect}
      />
      <ChatThread key={target.sessionId} target={target} />
    </div>
  );
}

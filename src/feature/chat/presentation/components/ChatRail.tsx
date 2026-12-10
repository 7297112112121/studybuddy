"use client";

/**
 * AI 伙伴聊天轨组合层:单栏状态切换——默认呈现角色聊天列表(不挂线程),
 * 点选角色即解析目标并切换为该角色聊天面板,返回钮回到角色面板;装载与
 * 自动建会话失败经失败分支策略呈现重试行。
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";

import { useApiFailureHandler } from "@/share/api/contract";
import { useChatStore } from "@/stores/chat";

import AgentChatList from "./AgentChatList";
import ChatThread from "./ChatThread";

export default function ChatRail() {
  const t = useTranslations("chat");
  const agents = useChatStore((state) => state.agents);
  const userRoles = useChatStore((state) => state.userRoles);
  const selectedAgentId = useChatStore((state) => state.selectedAgentId);
  const target = useChatStore((state) => state.target);
  const loaded = useChatStore((state) => state.loaded);
  const loadAgents = useChatStore((state) => state.loadAgents);
  const loadUserRoles = useChatStore((state) => state.loadUserRoles);
  const selectAgent = useChatStore((state) => state.selectAgent);
  const handleApiFailure = useApiFailureHandler();
  // 单栏视图态:list=角色面板(默认),chat=当前角色聊天面板(返回钮回流)
  const [view, setView] = useState<"list" | "chat">("list");
  const [loadFailed, setLoadFailed] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);

  // 首轮装载:agent 清单与用户级角色清单并行;任一失败经失败分支策略
  // 呈现重试行,重试重发两路
  useEffect(() => {
    void loadAgents().then((result) => {
      if (result && !result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setLoadFailed(true),
        });
      }
    });
    void loadUserRoles().then((result) => {
      if (result && !result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setLoadFailed(true),
        });
      }
    });
  }, [loadAgents, loadUserRoles, handleApiFailure]);

  const reload = () => {
    setLoadFailed(false);
    void loadAgents().then((result) => {
      if (result && !result.ok) {
        void handleApiFailure(result, {
          onFailure: () => setLoadFailed(true),
        });
      }
    });
    void loadUserRoles().then((result) => {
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
        return;
      }
      // 目标解析成功才切入聊天面板;竞态过期(null)留在角色面板
      if (result) setView("chat");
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
  if (createFailed) {
    return retryEntry(t("agent.createFailed"), () =>
      handleSelect(selectedAgentId ?? ""),
    );
  }
  if (view === "list") {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-3">
        <AgentChatList
          agents={agents}
          userRoles={userRoles}
          selectedAgentId={selectedAgentId}
          onSelect={handleSelect}
        />
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col p-3">
      <button
        type="button"
        onClick={() => setView("list")}
        className="mb-2 flex h-8 cursor-pointer items-center gap-1.5 self-start rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("agent.back")}
      </button>
      {target === null ? (
        <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
          {t("empty.loading")}
        </div>
      ) : (
        <ChatThread key={target.sessionId} target={target} />
      )}
    </div>
  );
}

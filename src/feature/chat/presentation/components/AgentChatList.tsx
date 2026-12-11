"use client";

/**
 * agent 聊天列表(纯展示):QQ 桌面端用户列表形态——首字头像 + 名称,
 * 点选即聊;选择经回调上抛,本件不持业务状态。数据源为后端过滤后的
 * 已发布 agent 清单(AXY-31:单一清单,无平台/用户分组);清单为空时
 * 呈现空态文案。
 */
import { useTranslations } from "next-intl";
import type { KeyboardEvent } from "react";

import type { ChatAgentView } from "@/feature/chat/validation";

type AgentChatListProps = {
  agents: ChatAgentView[];
  selectedAgentId: string | null;
  onSelect: (agentId: string) => void;
};

export default function AgentChatList({
  agents,
  selectedAgentId,
  onSelect,
}: AgentChatListProps) {
  const t = useTranslations("chat");

  // 方向键在行间移动焦点(视觉顺序连续),Enter/Space 由原生按钮触发
  const handleArrow = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        "button[data-chat-row]",
      ),
    );
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "ArrowDown"
        ? rows[(index + 1) % rows.length]
        : rows[(index - 1 + rows.length) % rows.length];
    next?.focus();
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      onKeyDown={handleArrow}
    >
      {agents.length === 0 ? (
        <p className="flex h-10 items-center px-3 text-xs text-muted-foreground">
          {t("agent.empty")}
        </p>
      ) : (
        <div role="listbox" aria-label={t("agent.label")} className="px-1.5">
          {agents.map((agent) => {
            const selected = agent.id === selectedAgentId;
            return (
              <button
                key={agent.id}
                type="button"
                data-chat-row
                role="option"
                aria-selected={selected}
                onClick={() => onSelect(agent.id)}
                className={`flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg border-l-2 px-3 text-left text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  selected
                    ? "border-primary bg-accent font-medium"
                    : "border-transparent hover:bg-accent active:bg-accent"
                }`}
              >
                <span
                  aria-hidden
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-medium text-primary"
                >
                  {agent.name.slice(0, 1)}
                </span>
                <span className="truncate">{agent.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

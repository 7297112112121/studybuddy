"use client";

/**
 * agent 聊天列表(纯展示):首字头像 + 名称 + 最近消息预览的卡片形态,
 * 点选即聊;选择经回调上抛,本件不持业务状态。数据源为后端过滤后的
 * 已发布 agent 清单(AXY-31:单一清单,无平台/用户分组);预览为增强
 * 信息,无消息呈占位文案。清单为空时呈现空态文案。
 */
import { useTranslations } from "next-intl";
import type { KeyboardEvent } from "react";

import type {
  ChatAgentPreviewView,
  ChatAgentView,
} from "@/feature/chat/validation";

type AgentChatListProps = {
  agents: ChatAgentView[];
  /** 各 agent 最近会话消息预览(增强信息,缺失呈占位文案)。 */
  previews: ChatAgentPreviewView[];
  selectedAgentId: string | null;
  onSelect: (agentId: string) => void;
};

/** 条目角标时间:当日显 HH:MM,跨日显 MM-DD;空/不可解析不呈现。 */
function previewTimeOf(updatedAt: string): string | null {
  if (updatedAt === "") return null;
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    const hh = String(date.getHours()).padStart(2, "0");
    const mm = String(date.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  }
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function AgentChatList({
  agents,
  previews,
  selectedAgentId,
  onSelect,
}: AgentChatListProps) {
  const t = useTranslations("chat");
  const previewOf = new Map(previews.map((item) => [item.agentId, item]));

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
            const preview = previewOf.get(agent.id);
            const previewText =
              preview !== undefined && preview.preview !== ""
                ? preview.preview
                : t("agent.noMessage");
            const timeText =
              preview !== undefined ? previewTimeOf(preview.updatedAt) : null;
            return (
              <button
                key={agent.id}
                type="button"
                data-chat-row
                role="option"
                aria-selected={selected}
                onClick={() => onSelect(agent.id)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  selected
                    ? "bg-accent font-medium"
                    : "hover:bg-accent active:bg-accent"
                }`}
              >
                <span
                  aria-hidden
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-medium text-primary"
                >
                  {agent.name.slice(0, 1)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate">{agent.name}</span>
                  {/* 预览与角标时间为补充信息,aria-hidden 保持选项名=名称 */}
                  <span
                    aria-hidden
                    className="line-clamp-2 text-[11px] leading-4 text-muted-foreground"
                  >
                    {previewText}
                  </span>
                </span>
                {timeText !== null && (
                  <span
                    aria-hidden
                    className="shrink-0 self-start text-[10px] text-muted-foreground"
                  >
                    {timeText}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

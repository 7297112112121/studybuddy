"use client";

import { useTranslations } from "next-intl";

import type { AdminAgentView } from "@/feature/admin/validation";

type AgentManagerListRowProps = {
  agent: AdminAgentView;
  active: boolean;
  onSelect: (id: string) => void;
};

// 条目头像取色板:id 字符码求和稳定取色(同名同色,刷新不变)
const AVATAR_COLOR_POOL = [
  "bg-cyan-500/15 text-cyan-600 dark:text-cyan-300",
  "bg-violet-500/15 text-violet-600 dark:text-violet-300",
  "bg-orange-500/15 text-orange-600 dark:text-orange-300",
  "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  "bg-pink-500/15 text-pink-600 dark:text-pink-300",
  "bg-blue-500/15 text-blue-600 dark:text-blue-300",
];

const avatarColorOf = (id: string) =>
  AVATAR_COLOR_POOL[
    [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) %
      AVATAR_COLOR_POOL.length
  ];

export default function AgentManagerListRow({
  agent,
  active,
  onSelect,
}: AgentManagerListRowProps) {
  const t = useTranslations("admin");
  const published = agent.published !== false;
  // 条目右角日期(MM-DD);空/不可解析不呈现(未持久占位行)
  const date = new Date(agent.createdAt);
  const rowDate =
    agent.createdAt && !Number.isNaN(date.getTime())
      ? `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
      : null;

  return (
    <button
      type="button"
      onClick={() => onSelect(agent.id)}
      className={`mx-2 flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
        active ? "bg-accent" : "hover:bg-muted active:bg-accent"
      }`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${avatarColorOf(agent.id)}`}
      >
        {agent.name.slice(0, 1)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{agent.name}</span>
        <span className="line-clamp-2 text-[11px] leading-4 text-muted-foreground">
          {agent.systemPrompt}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5">
        {rowDate != null && (
          <span className="text-[10px] text-muted-foreground">{rowDate}</span>
        )}
        <span
          data-testid={`agent-status-${agent.id}`}
          title={published ? t("panel.published") : t("panel.unpublished")}
          className={`h-2 w-2 rounded-full ${
            published ? "bg-emerald-500" : "bg-red-500"
          }`}
        />
      </span>
    </button>
  );
}

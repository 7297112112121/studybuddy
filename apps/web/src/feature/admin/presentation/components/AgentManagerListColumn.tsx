"use client";

import { useTranslations } from "next-intl";

import AgentManagerListRow from "./AgentManagerListRow";
import type { AdminAgentItem } from "./AgentManagerPanel.types";

type AgentManagerListColumnProps = {
  agents: AdminAgentItem[];
  selectedId: string | null;
  loadError: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onOpenPreset: () => void;
  onRetry: () => void;
};

export default function AgentManagerListColumn({
  agents,
  selectedId,
  loadError,
  onSelect,
  onCreate,
  onOpenPreset,
  onRetry,
}: AgentManagerListColumnProps) {
  const t = useTranslations("admin");
  // 清单分类(按来源):系统预定义实例与管理员自建 agent 各成一组
  const presetAgents = agents.filter((agent) => agent.isPreset === true);
  const adminAgents = agents.filter((agent) => agent.isPreset !== true);

  const renderAgentRow = (agent: AdminAgentItem) => (
    <AgentManagerListRow
      key={agent.id}
      agent={agent}
      active={agent.id === selectedId}
      onSelect={onSelect}
    />
  );

  return (
    <aside className="flex w-[280px] shrink-0 flex-col border-r border-border">
      <div className="flex gap-2 border-b border-border px-3 py-2">
        <button
          type="button"
          onClick={onCreate}
          className="h-8 flex-1 rounded-lg border border-primary/50 px-2 text-sm text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
        >
          {t("panel.create")}
        </button>
        <button
          type="button"
          onClick={onOpenPreset}
          data-testid="open-preset-dialog"
          className="h-8 flex-1 rounded-lg border border-primary/50 px-2 text-sm text-primary transition-colors hover:bg-primary/10 active:bg-primary/15"
        >
          {t("panel.addPreset")}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto pb-2" data-testid="agent-list">
        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span aria-hidden>⚠</span>
              <span>{t("panel.loadFailed")}</span>
              <button
                type="button"
                onClick={onRetry}
                className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
              >
                {t("panel.retry")}
              </button>
            </div>
          </div>
        ) : agents.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted-foreground">
            {t("panel.emptyList")}
          </p>
        ) : (
          <>
            <div data-testid="agent-group-preset">
              <p className="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                {t("panel.presetGroup")}({presetAgents.length})
              </p>
              {presetAgents.map(renderAgentRow)}
            </div>
            <div data-testid="agent-group-admin">
              <p className="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                {t("panel.adminGroup")}({adminAgents.length})
              </p>
              {adminAgents.map(renderAgentRow)}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

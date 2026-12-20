"use client";

import { useTranslations } from "next-intl";

import type { AdminAgentView } from "@/feature/admin/validation";

type AgentListColumnProps = {
  agents: AdminAgentView[];
  saving: boolean;
  boundAgentId: string | null;
  onSelect: (agentId: string) => void;
};

export default function AgentListColumn({
  agents,
  saving,
  boundAgentId,
  onSelect,
}: AgentListColumnProps) {
  const t = useTranslations("admin.gradingBinding");
  const publishedList = agents.filter((agent) => agent.published !== false);
  const unpublishedList = agents.filter((agent) => agent.published === false);

  const renderAgentItem = (agent: AdminAgentView, bindable: boolean) => (
    <li key={agent.id}>
      <button
        type="button"
        disabled={saving || !bindable}
        title={bindable ? undefined : t("unpublishedHint")}
        data-testid={`business-agent-${agent.id}`}
        onClick={() => onSelect(agent.id)}
        className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs transition-colors ${
          bindable
            ? "border-border hover:bg-accent"
            : "cursor-not-allowed border-border bg-muted/40 text-muted-foreground opacity-70"
        }`}
      >
        {/* 单选指示:圆圈填充即当前绑定(agent 选中态随绑定写回即时切换) */}
        <span
          aria-hidden
          data-testid={`business-radio-${agent.id}`}
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
            boundAgentId === agent.id
              ? "border-primary"
              : "border-muted-foreground/40"
          }`}
        >
          {boundAgentId === agent.id && (
            <span className="h-2 w-2 rounded-full bg-primary" />
          )}
        </span>
        <span className="truncate">{agent.name}</span>
      </button>
    </li>
  );

  return (
    <section className="flex w-[340px] shrink-0 flex-col">
      <div className="border-b border-border px-4 py-3 text-sm font-semibold">
        {t("agentList")}
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-3">
        {agents.length === 0 ? (
          <p
            className="px-1 py-6 text-center text-xs text-muted-foreground"
            data-testid="business-agents-empty"
          >
            {t("emptyAgents")}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <div data-testid="business-agents-published">
              <p className="mb-1.5 px-1 text-xs font-medium text-muted-foreground">
                {t("publishedGroup")}({publishedList.length})
              </p>
              {publishedList.length > 0 ? (
                <ul className="space-y-1">
                  {publishedList.map((agent) => renderAgentItem(agent, true))}
                </ul>
              ) : (
                <p className="px-1 text-xs text-muted-foreground">
                  {t("unpublishedHint")}
                </p>
              )}
            </div>
            {unpublishedList.length > 0 ? (
              <div data-testid="business-agents-unpublished">
                <p className="mb-1.5 px-1 text-xs font-medium text-muted-foreground">
                  {t("unpublishedGroup")}({unpublishedList.length})
                </p>
                <ul className="space-y-1">
                  {unpublishedList.map((agent) =>
                    renderAgentItem(agent, false),
                  )}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

"use client";

import { useTranslations } from "next-intl";

import { Switch } from "@/components/ui/switch";
import type {
  AdminToolGroupView,
  AdminToolView,
} from "@/feature/tool/validation";

import ToolListRow from "./ToolListRow";

type ToolPanelListColumnProps = {
  tools: AdminToolView[];
  selectedId: string | null;
  loadError: boolean;
  groups: AdminToolGroupView[];
  toggling: boolean;
  collapsedKeys: ReadonlySet<string>;
  onToggleCollapsed: (groupKey: string) => void;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onToggleGroup?: (groupKey: string, enabled: boolean) => void;
  onRetry: () => void;
};

export default function ToolPanelListColumn({
  tools,
  selectedId,
  loadError,
  groups,
  toggling,
  collapsedKeys,
  onToggleCollapsed,
  onSelect,
  onCreate,
  onToggleGroup,
  onRetry,
}: ToolPanelListColumnProps) {
  const t = useTranslations("admin");

  return (
    <aside
      data-testid="tool-list"
      className="flex w-[280px] shrink-0 flex-col border-r border-border"
    >
      <div className="p-4">
        <button
          type="button"
          onClick={onCreate}
          className="h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-95"
        >
          {t("tools.create")}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto pb-2">
        {groups.map((group) => (
          <div
            key={group.groupKey}
            data-testid={`tool-group-${group.groupKey}`}
            className="border-b border-border"
          >
            <div className="flex items-center gap-2 px-4 py-2.5">
              <button
                type="button"
                aria-expanded={!collapsedKeys.has(group.groupKey)}
                onClick={() => onToggleCollapsed(group.groupKey)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span
                  aria-hidden
                  className="shrink-0 text-[10px] text-muted-foreground"
                >
                  {collapsedKeys.has(group.groupKey) ? "▸" : "▾"}
                </span>
                <span className="truncate text-sm font-medium">
                  {group.name}
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {t("tools.groupMemberCount", {
                    count: group.memberToolIds.length,
                  })}
                </span>
              </button>
              <Switch
                id={`tool-group-${group.groupKey}`}
                aria-label={group.name}
                checked={group.enabled}
                disabled={toggling}
                onCheckedChange={(checked) =>
                  onToggleGroup?.(group.groupKey, checked)
                }
              />
            </div>
            {!collapsedKeys.has(group.groupKey) &&
              tools
                .filter((tool) => group.memberToolIds.includes(tool.id))
                .map((tool) => (
                  <div key={tool.id} className="pl-6">
                    <ToolListRow
                      tool={tool}
                      active={tool.id === selectedId}
                      onSelect={onSelect}
                    />
                  </div>
                ))}
          </div>
        ))}
        {loadError ? (
          <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span aria-hidden>⚠</span>
              <span>{t("tools.loadFailed")}</span>
              <button
                type="button"
                onClick={onRetry}
                className="rounded-md border border-destructive/50 px-2 py-0.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
              >
                {t("tools.retry")}
              </button>
            </div>
          </div>
        ) : tools.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted-foreground">
            {t("tools.emptyList")}
          </p>
        ) : (
          tools
            .filter(
              (tool) =>
                !groups.some((group) => group.memberToolIds.includes(tool.id)),
            )
            .map((tool) => (
              <ToolListRow
                key={tool.id}
                tool={tool}
                active={tool.id === selectedId}
                onSelect={onSelect}
              />
            ))
        )}
      </div>
    </aside>
  );
}

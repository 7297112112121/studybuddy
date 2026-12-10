"use client";

/**
 * Agent 工具区段:启用中工具复选清单,整组替换随 agent 表单保存提交;
 * 未启用残留绑定呈禁选态(防御展示,禁用即踢出后自然消失)。
 */
import { useTranslations } from "next-intl";

import { TOOL_CATEGORY_INTERNAL } from "@/feature/tool/validation";
import type { AdminToolView } from "@/feature/tool/validation";

type AgentToolsSectionProps = {
  tools: AdminToolView[];
  selectedToolIds: ReadonlySet<string>;
  disabled: boolean;
  onToggleTool: (toolId: string, checked: boolean) => void;
};

export default function AgentToolsSection(props: AgentToolsSectionProps) {
  const t = useTranslations("admin");
  const enabled = props.tools.filter((tool) => tool.enabled);
  const staleBound = props.tools.filter(
    (tool) => !tool.enabled && props.selectedToolIds.has(tool.id),
  );

  if (enabled.length === 0 && staleBound.length === 0) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">
          {t("agentTools.title")}
        </h3>
        <p className="text-xs text-muted-foreground">{t("agentTools.empty")}</p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-medium text-muted-foreground">
        {t("agentTools.title")}
      </h3>
      <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/40 p-3">
        {[...enabled, ...staleBound].map((tool) => (
          <label
            key={tool.id}
            className={`flex items-center gap-2 text-sm ${
              tool.enabled ? "cursor-pointer" : "cursor-not-allowed opacity-50"
            }`}
          >
            <input
              type="checkbox"
              checked={props.selectedToolIds.has(tool.id)}
              disabled={props.disabled || !tool.enabled}
              onChange={(event) =>
                props.onToggleTool(tool.id, event.target.checked)
              }
              className="h-4 w-4 accent-primary"
            />
            <span className="truncate">{tool.name}</span>
            <span className="ml-auto text-[10px] text-muted-foreground">
              {tool.category === TOOL_CATEGORY_INTERNAL
                ? t("tools.categoryInternal")
                : t("tools.categoryMcp")}
            </span>
          </label>
        ))}
      </div>
      {staleBound.length > 0 && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          {t("agentTools.disabledHint")}
        </p>
      )}
    </section>
  );
}

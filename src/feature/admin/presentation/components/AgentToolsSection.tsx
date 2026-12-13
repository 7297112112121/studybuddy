"use client";

/**
 * Agent 工具区段:启用中工具复选清单,整组替换随 agent 表单保存提交;
 * 未启用残留绑定呈禁选态(防御展示,禁用即踢出后自然消失)。工具组成员
 * 以组行呈现(组名代表全部成员,组级勾选,不可单勾——BR-5);非组工具
 * 保持逐工具勾选。
 */
import { useTranslations } from "next-intl";

import { TOOL_CATEGORY_INTERNAL } from "@/feature/tool/validation";
import type {
  AdminToolGroupView,
  AdminToolView,
} from "@/feature/tool/validation";

type AgentToolsSectionProps = {
  tools: AdminToolView[];
  selectedToolIds: ReadonlySet<string>;
  disabled: boolean;
  onToggleTool: (toolId: string, checked: boolean) => void;
  /** 工具组视图:提供时组级呈现(组行勾选,组员不再单列)。 */
  groups?: AdminToolGroupView[];
  selectedGroupKeys?: ReadonlySet<string>;
  onToggleGroup?: (groupKey: string, checked: boolean) => void;
};

export default function AgentToolsSection(props: AgentToolsSectionProps) {
  const t = useTranslations("admin");
  const enabled = props.tools.filter((tool) => tool.enabled);
  const staleBound = props.tools.filter(
    (tool) => !tool.enabled && props.selectedToolIds.has(tool.id),
  );
  const groups = props.groups ?? [];
  const groupKeys = new Set(groups.map((group) => group.groupKey));
  // 组成员不单列(BR-5 不可单勾);组视图未提供的组员工具暂以单工具呈现
  const groupedMemberIds = new Set(
    groups.flatMap((group) => group.memberToolIds),
  );
  const standaloneEnabled = enabled.filter(
    (tool) =>
      !groupKeys.has(tool.toolGroupKey ?? "") || !groupedMemberIds.has(tool.id),
  );

  if (
    groups.length === 0 &&
    standaloneEnabled.length === 0 &&
    staleBound.length === 0
  ) {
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
        {groups.map((group) => (
          <label
            key={group.groupKey}
            className="flex items-center gap-2 text-sm"
          >
            <input
              type="checkbox"
              checked={props.selectedGroupKeys?.has(group.groupKey) ?? false}
              disabled={props.disabled}
              onChange={(event) =>
                props.onToggleGroup?.(group.groupKey, event.target.checked)
              }
              className="h-4 w-4 accent-primary"
            />
            <span className="truncate">{group.name}</span>
            <span className="ml-auto text-[10px] text-muted-foreground">
              {t("tools.groupMemberCount", {
                count: group.memberToolIds.length,
              })}
            </span>
          </label>
        ))}
        {[...standaloneEnabled, ...staleBound].map((tool) => (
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

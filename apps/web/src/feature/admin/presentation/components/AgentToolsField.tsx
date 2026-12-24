"use client";

import type { AdminToolView } from "@/feature/tool/validation";
import {
  deriveSelectedGroupKeys,
  deriveToolGroups,
} from "@/feature/tool/domain/tool-groups";

import AgentToolsSection from "./AgentToolsSection";

type AgentToolsFieldProps = {
  tools: AdminToolView[];
  agentToolIds: ReadonlySet<string>;
  disabled: boolean;
  onToggleTool: (toolId: string, checked: boolean) => void;
};

export default function AgentToolsField({
  tools,
  agentToolIds,
  disabled,
  onToggleTool,
}: AgentToolsFieldProps) {
  return (
    <AgentToolsSection
      tools={tools}
      selectedToolIds={agentToolIds}
      groups={deriveToolGroups(tools)}
      selectedGroupKeys={deriveSelectedGroupKeys(
        deriveToolGroups(tools),
        agentToolIds,
      )}
      disabled={disabled}
      onToggleTool={onToggleTool}
      onToggleGroup={(groupKey, checked) => {
        // 组级勾选展开为整组成员勾选(整组出现或整组缺席,随 agent 表单
        // 保存提交);非组成员不受影响
        const group = deriveToolGroups(tools).find(
          (item) => item.groupKey === groupKey,
        );
        if (group === undefined) return;
        for (const toolId of group.memberToolIds) {
          onToggleTool(toolId, checked);
        }
      }}
    />
  );
}

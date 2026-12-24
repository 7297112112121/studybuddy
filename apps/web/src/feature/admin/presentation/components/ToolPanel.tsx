"use client";

/**
 * 工具管理面板:左清单(分类与启用徽标)右详情;mcp 工具走编辑表单,
 * 内部工具只读展示仅启停;禁用已绑定工具时列受影响 agent 确认弹窗。
 */
import type {
  AdminToolGroupView,
  AdminToolView,
} from "@/feature/tool/validation";
import type { ToolDraft } from "@/feature/tool/domain/tool-draft";

import ToolDetailSection from "./ToolDetailSection";
import ToolKickConfirmDialog from "./ToolKickConfirmDialog";
import ToolPanelListColumn from "./ToolPanelListColumn";
import type { ToolCredentialFieldsProps } from "./ToolCredentialFields";
import { useToolPanel } from "./useToolPanel";

type ToolPanelProps = {
  tools: AdminToolView[];
  selectedId: string | null;
  draft: ToolDraft | null;
  fieldErrors: ReadonlySet<string>;
  saveError: boolean;
  loadError: boolean;
  /** 启停请求在途:确认钮与开关禁用防双发。 */
  toggling: boolean;
  /** 禁用确认弹窗载荷:非 null 即弹窗开,确认/取消归 store 收口。 */
  kickAgents: { agentId: string; agentName: string }[] | null;
  kickLoading: boolean;
  /** 工具组视图与组停用弹窗载荷(提供时清单区呈现组行,组级整体启停)。 */
  groups?: AdminToolGroupView[];
  groupKickAgents?: { agentId: string; agentName: string }[] | null;
  groupKickLoading?: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDraftChange: (draft: ToolDraft) => void;
  onSave: () => void;
  onDiscard: () => void;
  onToggle: (tool: AdminToolView, enabled: boolean) => void;
  onConfirmKick: () => void;
  onCancelKick: () => void;
  /** 组级启停与组停用确认弹窗回调(确认防线同单工具;弹窗上下文归 store)。 */
  onToggleGroup?: (groupKey: string, enabled: boolean) => void;
  onConfirmGroupKick?: () => void;
  onCancelGroupKick?: () => void;
  onRetry: () => void;
  /** 联网搜索密钥配置区载荷(仅联网搜索组成员呈现)。 */
  credential?: ToolCredentialFieldsProps | null;
};

export default function ToolPanel(props: ToolPanelProps) {
  const { selected, isNew, collapsedKeys, toggleCollapsed } = useToolPanel({
    tools: props.tools,
    selectedId: props.selectedId,
  });
  const kickAgents = props.kickAgents ?? [];

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <ToolPanelListColumn
        tools={props.tools}
        selectedId={props.selectedId}
        loadError={props.loadError}
        groups={props.groups ?? []}
        toggling={props.toggling}
        collapsedKeys={collapsedKeys}
        onToggleCollapsed={toggleCollapsed}
        onSelect={props.onSelect}
        onCreate={props.onCreate}
        onToggleGroup={props.onToggleGroup}
        onRetry={props.onRetry}
      />
      <ToolDetailSection
        selected={selected}
        draft={props.draft}
        fieldErrors={props.fieldErrors}
        saveError={props.saveError}
        isNew={isNew}
        toggling={props.toggling}
        onDraftChange={props.onDraftChange}
        onSave={props.onSave}
        onDiscard={props.onDiscard}
        onToggle={props.onToggle}
        credential={props.credential}
      />
      <ToolKickConfirmDialog
        kind="tool"
        open={props.kickAgents !== null}
        agents={kickAgents}
        loading={props.kickLoading}
        toggling={props.toggling}
        onConfirm={props.onConfirmKick}
        onCancel={props.onCancelKick}
      />
      {/* 组停用确认弹窗:受影响 agent 反查载荷,确认防线与单工具同构(BR-6) */}
      <ToolKickConfirmDialog
        kind="group"
        open={(props.groupKickAgents ?? null) !== null}
        agents={props.groupKickAgents ?? []}
        loading={Boolean(props.groupKickLoading)}
        toggling={props.toggling}
        onConfirm={() => props.onConfirmGroupKick?.()}
        onCancel={() => props.onCancelGroupKick?.()}
      />
    </div>
  );
}

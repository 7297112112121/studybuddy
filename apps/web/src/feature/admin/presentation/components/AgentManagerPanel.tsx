"use client";

/**
 * Agent 管理主从面板(组合层):左清单列 + 右编辑区;编辑区装配
 * AgentConfigForm(基础/调优平铺 + 高危折叠区),未保存改动以条提示与
 * 字段高亮自证,不再设对比视图。(AXY-31:新建与删除入口恢复——
 * 创建经 AgentCreateDialog 一步填全,删除经确认弹窗随链级联。)
 */
import { useTranslations } from "next-intl";

import { diffFieldKeys } from "@/feature/admin/domain/agent-config";
import { PresetAddDialog } from "@/feature/preset-agent";

import AgentCreateDialog from "./AgentCreateDialog";
import AgentDeleteConfirmDialog from "./AgentDeleteConfirmDialog";
import AgentManagerDetailSection from "./AgentManagerDetailSection";
import AgentManagerListColumn from "./AgentManagerListColumn";
import type { AgentManagerPanelProps } from "./AgentManagerPanel.types";
import DispatchDeleteConfirmDialog from "./DispatchDeleteConfirmDialog";
import DispatchDialog from "./DispatchDialog";
import DispatchToggleConfirmDialog from "./DispatchToggleConfirmDialog";
import PresetUpdateConfirmDialog from "./PresetUpdateConfirmDialog";
import { useAgentManagerPanel } from "./useAgentManagerPanel";

export type { AdminAgentItem } from "./AgentManagerPanel.types";

export default function AgentManagerPanel(props: AgentManagerPanelProps) {
  const t = useTranslations("admin");
  const { presetOpen, openPreset, closePreset } = useAgentManagerPanel();
  const selected =
    props.agents.find((agent) => agent.id === props.selectedId) ?? null;
  const draft = props.draft;
  const modified =
    selected != null &&
    draft != null &&
    diffFieldKeys(selected, draft).length > 0;

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-border bg-card">
      <AgentManagerListColumn
        agents={props.agents}
        selectedId={props.selectedId}
        loadError={props.loadError}
        onSelect={props.onSelect}
        onCreate={props.onCreate}
        onOpenPreset={openPreset}
        onRetry={props.onRetry}
      />
      {/* 预定义添加弹窗:装载/添加事件内聚弹窗组件,添加后刷新 agent 清单 */}
      <PresetAddDialog
        open={presetOpen}
        onClose={closePreset}
        onAdded={() => props.onReloadAgents()}
      />
      {selected == null || draft == null ? (
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            {t("panel.emptyDetail")}
          </div>
        </section>
      ) : (
        <AgentManagerDetailSection
          selected={selected}
          draft={draft}
          modified={modified}
          modelConfigs={props.modelConfigs}
          tools={props.tools}
          agentToolIds={props.agentToolIds}
          fieldErrors={props.fieldErrors}
          onDraftChange={props.onDraftChange}
          onToggleTool={props.onToggleTool}
          onDiscard={props.onDiscard}
          saveError={props.saveError}
          onSave={props.onSave}
          onTogglePublish={props.onTogglePublish}
          onDeleteAgent={props.onDeleteAgent}
          pendingPublish={props.pendingPublish}
          publishing={props.publishing}
          publishError={props.publishError}
          publishErrorCode={props.publishErrorCode}
          onConfirmPublish={props.onConfirmPublish}
          onCancelPublish={props.onCancelPublish}
          dispatchRules={props.dispatchRules}
          dispatchLoadError={props.dispatchLoadError}
          dispatchCreateOpen={props.dispatchCreateOpen}
          dispatchCreating={props.dispatchCreating}
          dispatchError={props.dispatchError}
          pendingDispatchToggle={props.pendingDispatchToggle}
          pendingDispatchDeleteId={props.pendingDispatchDeleteId}
          onLoadDispatchRulesRetry={props.onLoadDispatchRulesRetry}
          onCreateDispatch={props.onCreateDispatch}
          onSubmitDispatchCreate={props.onSubmitDispatchCreate}
          onCancelDispatchCreate={props.onCancelDispatchCreate}
          onToggleDispatchRequest={props.onToggleDispatchRequest}
          onConfirmDispatchToggle={props.onConfirmDispatchToggle}
          onCancelDispatchToggle={props.onCancelDispatchToggle}
          onDeleteDispatchRequest={props.onDeleteDispatchRequest}
          onConfirmDispatchDelete={props.onConfirmDispatchDelete}
          onCancelDispatchDelete={props.onCancelDispatchDelete}
          pendingPresetUpdate={props.pendingPresetUpdate}
          presetUpdating={props.presetUpdating}
          presetUpdateError={props.presetUpdateError}
          onRequestPresetUpdate={props.onRequestPresetUpdate}
          onConfirmPresetUpdate={props.onConfirmPresetUpdate}
          onCancelPresetUpdate={props.onCancelPresetUpdate}
        />
      )}
      <AgentCreateDialog
        open={props.createOpen}
        modelConfigs={props.modelConfigs}
        creating={props.creating}
        createError={props.createError}
        onSubmit={props.onCreateSubmit}
        onCancel={props.onCancelCreate}
      />
      <DispatchDialog
        open={props.dispatchCreateOpen}
        creating={props.dispatchCreating}
        createError={props.dispatchError}
        onSubmit={props.onSubmitDispatchCreate}
        onCancel={props.onCancelDispatchCreate}
      />
      <DispatchToggleConfirmDialog
        pendingEnabled={props.pendingDispatchToggle?.enabled ?? null}
        toggling={props.dispatchToggling}
        error={props.dispatchToggleError}
        onConfirm={props.onConfirmDispatchToggle}
        onCancel={props.onCancelDispatchToggle}
      />
      <DispatchDeleteConfirmDialog
        open={props.pendingDispatchDeleteId !== null}
        deleting={props.dispatchDeleting}
        error={props.dispatchDeleteError}
        onConfirm={props.onConfirmDispatchDelete}
        onCancel={props.onCancelDispatchDelete}
      />
      <AgentDeleteConfirmDialog
        open={props.pendingDeleteId !== null}
        agentName={
          props.agents.find((agent) => agent.id === props.pendingDeleteId)
            ?.name ?? ""
        }
        deleting={props.deleting}
        error={props.deleteError}
        onConfirm={props.onConfirmDelete}
        onCancel={props.onCancelDelete}
      />
      <PresetUpdateConfirmDialog
        open={props.pendingPresetUpdate}
        updating={props.presetUpdating}
        error={props.presetUpdateError}
        onConfirm={props.onConfirmPresetUpdate}
        onCancel={props.onCancelPresetUpdate}
      />
    </div>
  );
}

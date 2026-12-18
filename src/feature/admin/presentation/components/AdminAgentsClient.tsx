"use client";

/**
 * Agent 配置管理页客户端边界:store 居中接线——取数 effect 调 store
 * action 写自身,面板事件直转 action;失败分派走统一失败分支策略
 * (UNAUTHORIZED 跳登录,其余域码落空态)。(AXY-31:创建/删除事件通道
 * 恢复,经 store action 直转。)
 */
import { useEffect } from "react";

import { useApiFailureHandler } from "@/share/api/contract";
import { useAdminAgentsStore } from "@/feature/admin/presentation/store";
import { useModelConfigStore } from "@/feature/model-config/presentation/store";
import { useToolStore } from "@/feature/tool/presentation/store";
import AgentManagerPanel from "@/feature/admin/presentation/components/AgentManagerPanel";

export default function AdminAgentsClient() {
  const {
    agents,
    agentToolIds,
    selectedId,
    draft,
    saveError,
    fieldErrors,
    loadError,
    loadAgents,
    loadAgentTools,
    selectAgent,
    setDraft,
    toggleAgentTool,
    saveDraft,
    discardDraft,
    publishing,
    publishError,
    publishErrorCode,
    pendingPublish,
    requestPublish,
    confirmPublish,
    cancelPublish,
    createOpen,
    creating,
    createError,
    pendingDeleteId,
    deleting,
    deleteError,
    requestCreate,
    submitCreate,
    cancelCreate,
    requestDelete,
    confirmDelete,
    cancelDelete,
    dispatchRules,
    dispatchLoadError,
    dispatchCreateOpen,
    dispatchCreating,
    dispatchError,
    pendingDispatchToggle,
    dispatchToggling,
    dispatchToggleError,
    pendingDispatchDeleteId,
    dispatchDeleting,
    dispatchDeleteError,
    loadDispatchRules,
    requestDispatchCreate,
    submitDispatchCreate,
    cancelDispatchCreate,
    requestDispatchToggle,
    confirmDispatchToggle,
    cancelDispatchToggle,
    requestDispatchDelete,
    confirmDispatchDelete,
    cancelDispatchDelete,
  } = useAdminAgentsStore();
  // 模型配置清单:agent 表单绑定模型下拉的数据源
  const modelConfigs = useModelConfigStore((s) => s.modelConfigs);
  const loadModelConfigs = useModelConfigStore((s) => s.loadModelConfigs);
  // 工具清单:agent 工具区段复选数据源
  const tools = useToolStore((s) => s.tools);
  const loadTools = useToolStore((s) => s.loadTools);
  const handleApiFailure = useApiFailureHandler();

  useEffect(() => {
    void loadAgents().then((result) => {
      if (!result) return;
      if (!result.ok) {
        void handleApiFailure(result, {
          onFailure: () => {
            // 清单装载失败经 loadError 呈现错误条与重试;错误码细节归
            // 日志留痕(契约切面)
          },
        });
      }
    });
  }, [loadAgents, handleApiFailure]);

  // 模型配置清单:agent 表单绑定模型下拉的数据源,失败不阻断 agent 面板
  useEffect(() => {
    void loadModelConfigs();
  }, [loadModelConfigs]);

  // 工具清单:agent 工具区段复选数据源,失败不阻断 agent 面板
  useEffect(() => {
    void loadTools();
  }, [loadTools]);

  // 选中 agent 变化时装载其当前工具集(复选初始态)与投送规则清单
  useEffect(() => {
    if (selectedId === null) return;
    void loadAgentTools(selectedId);
    void loadDispatchRules(selectedId);
  }, [selectedId, loadAgentTools, loadDispatchRules]);

  return (
    <AgentManagerPanel
      agents={agents}
      modelConfigs={modelConfigs}
      tools={tools}
      agentToolIds={new Set(agentToolIds)}
      selectedId={selectedId}
      draft={draft}
      saveError={saveError}
      fieldErrors={new Set(fieldErrors)}
      loadError={loadError}
      onSelect={selectAgent}
      onDraftChange={setDraft}
      onToggleTool={toggleAgentTool}
      onSave={() => void saveDraft()}
      onDiscard={discardDraft}
      onRetry={() => void loadAgents()}
      onReloadAgents={() => void loadAgents()}
      publishing={publishing}
      publishError={publishError}
      publishErrorCode={publishErrorCode}
      pendingPublish={pendingPublish}
      onTogglePublish={requestPublish}
      onConfirmPublish={() => void confirmPublish()}
      onCancelPublish={cancelPublish}
      createOpen={createOpen}
      creating={creating}
      createError={createError}
      onCreate={requestCreate}
      onCreateSubmit={(input) => void submitCreate(input)}
      onCancelCreate={cancelCreate}
      pendingDeleteId={pendingDeleteId}
      deleting={deleting}
      deleteError={deleteError}
      onDeleteAgent={requestDelete}
      onConfirmDelete={() => void confirmDelete()}
      onCancelDelete={cancelDelete}
      dispatchRules={dispatchRules}
      dispatchLoadError={dispatchLoadError}
      dispatchCreateOpen={dispatchCreateOpen}
      dispatchCreating={dispatchCreating}
      dispatchError={dispatchError}
      pendingDispatchToggle={pendingDispatchToggle}
      dispatchToggling={dispatchToggling}
      dispatchToggleError={dispatchToggleError}
      pendingDispatchDeleteId={pendingDispatchDeleteId}
      dispatchDeleting={dispatchDeleting}
      dispatchDeleteError={dispatchDeleteError}
      onLoadDispatchRulesRetry={() => {
        if (selectedId !== null) void loadDispatchRules(selectedId);
      }}
      onCreateDispatch={requestDispatchCreate}
      onSubmitDispatchCreate={(input) => {
        if (selectedId === null) return;
        void submitDispatchCreate({ ...input, agentId: selectedId });
      }}
      onCancelDispatchCreate={cancelDispatchCreate}
      onToggleDispatchRequest={requestDispatchToggle}
      onConfirmDispatchToggle={() => void confirmDispatchToggle()}
      onCancelDispatchToggle={cancelDispatchToggle}
      onDeleteDispatchRequest={requestDispatchDelete}
      onConfirmDispatchDelete={() => void confirmDispatchDelete()}
      onCancelDispatchDelete={cancelDispatchDelete}
    />
  );
}

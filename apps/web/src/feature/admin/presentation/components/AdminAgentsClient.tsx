"use client";

/**
 * Agent 配置管理页客户端边界:store 居中接线——取数 effect 调 store
 * action 写自身,面板事件直转 action;失败分派走统一失败分支策略
 * (UNAUTHORIZED 跳登录,其余域码落空态)。(AXY-31:创建/删除事件通道
 * 恢复,经 store action 直转。)
 */
import AgentManagerPanel from "@/feature/admin/presentation/components/AgentManagerPanel";

import { useAdminAgentsClient } from "./useAdminAgentsClient";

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
    pendingPresetUpdate,
    presetUpdating,
    presetUpdateError,
    requestPresetUpdate,
    confirmPresetUpdate,
    cancelPresetUpdate,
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
    modelConfigs,
    tools,
  } = useAdminAgentsClient();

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
      pendingPresetUpdate={pendingPresetUpdate}
      presetUpdating={presetUpdating}
      presetUpdateError={presetUpdateError}
      onRequestPresetUpdate={requestPresetUpdate}
      onConfirmPresetUpdate={() => void confirmPresetUpdate()}
      onCancelPresetUpdate={cancelPresetUpdate}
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

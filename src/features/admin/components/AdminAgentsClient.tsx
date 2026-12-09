"use client";

/**
 * Agent 配置管理页客户端边界:store 居中接线——取数 effect 调 store
 * action 写自身,面板事件直转 action;失败分派走统一失败分支策略
 * (UNAUTHORIZED 跳登录,其余域码落空态)。
 */
import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { useApiFailureHandler } from "@/api/contract";
import { LOCAL_ID_PREFIX, useAdminStore } from "@/stores/admin";
import AgentManagerPanel from "@/features/admin/components/AgentManagerPanel";

export default function AdminAgentsClient() {
  const t = useTranslations("admin");
  const {
    agents,
    modelConfigs,
    tools,
    agentToolIds,
    selectedId,
    draft,
    saveError,
    deleting,
    deleteError,
    fieldErrors,
    loadError,
    loadAgents,
    loadModelConfigs,
    loadTools,
    loadAgentTools,
    selectAgent,
    createAgent,
    setDraft,
    toggleAgentTool,
    saveDraft,
    discardDraft,
    deleteAgent,
    publishing,
    publishError,
    pendingPublish,
    requestPublish,
    confirmPublish,
    cancelPublish,
  } = useAdminStore();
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

  // 选中 agent 变化时装载其当前工具集(复选初始态);未持久占位无服务端
  // 资源,跳过装载(判定与保存创建分支一致)
  useEffect(() => {
    if (selectedId === null || selectedId.startsWith(LOCAL_ID_PREFIX)) return;
    void loadAgentTools(selectedId);
  }, [selectedId, loadAgentTools]);

  return (
    <AgentManagerPanel
      agents={agents}
      modelConfigs={modelConfigs}
      tools={tools}
      agentToolIds={new Set(agentToolIds)}
      selectedId={selectedId}
      draft={draft}
      saveError={saveError}
      deleting={deleting}
      deleteError={deleteError}
      fieldErrors={new Set(fieldErrors)}
      loadError={loadError}
      onSelect={selectAgent}
      onCreate={() => createAgent(t("panel.create"))}
      onDraftChange={setDraft}
      onToggleTool={toggleAgentTool}
      onSave={() => void saveDraft()}
      onDiscard={discardDraft}
      onDelete={() => void deleteAgent()}
      onRetry={() => void loadAgents()}
      publishing={publishing}
      publishError={publishError}
      pendingPublish={pendingPublish}
      onTogglePublish={requestPublish}
      onConfirmPublish={() => void confirmPublish()}
      onCancelPublish={cancelPublish}
    />
  );
}

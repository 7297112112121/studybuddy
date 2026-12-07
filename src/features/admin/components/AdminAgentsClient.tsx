"use client";

/**
 * Agent 配置管理页客户端边界:store 居中接线——取数 effect 调 store
 * action 写自身,面板事件直转 action;失败分派走统一失败分支策略
 * (UNAUTHORIZED 跳登录,其余域码落空态)。
 */
import { useEffect } from "react";
import { useTranslations } from "next-intl";

import { useApiFailureHandler } from "@/api/contract";
import { useAdminStore } from "@/stores/admin";
import AgentManagerPanel from "@/features/admin/components/AgentManagerPanel";

export default function AdminAgentsClient() {
  const t = useTranslations("admin");
  const {
    agents,
    modelConfigs,
    selectedId,
    draft,
    saveError,
    deleting,
    deleteError,
    fieldErrors,
    loadError,
    loadAgents,
    loadModelConfigs,
    selectAgent,
    createAgent,
    setDraft,
    saveDraft,
    discardDraft,
    deleteAgent,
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

  return (
    <AgentManagerPanel
      agents={agents}
      modelConfigs={modelConfigs}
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
      onSave={() => void saveDraft()}
      onDiscard={discardDraft}
      onDelete={() => void deleteAgent()}
      onRetry={() => void loadAgents()}
    />
  );
}

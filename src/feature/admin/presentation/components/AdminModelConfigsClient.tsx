"use client";

/**
 * 模型配置管理页客户端边界:store 居中接线——清单/类型注册表取数 effect
 * 调 store action 或本地态写自身,面板事件直转 action;清单失败分派走
 * 统一失败分支策略(UNAUTHORIZED 跳登录)。
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { fetchAdminCredentialTypes } from "@/feature/model-config/requests";
import { useApiFailureHandler } from "@/share/api/contract";
import type { CredentialTypeItem } from "@/share/ai/agent-client";
import { useModelConfigStore } from "@/feature/model-config/presentation/store";
import ModelConfigPanel from "@/feature/admin/presentation/components/ModelConfigPanel";

export default function AdminModelConfigsClient() {
  const t = useTranslations("admin");
  const {
    modelConfigs,
    selectedModelConfigId,
    modelConfigDraft,
    modelConfigSaveError,
    modelConfigDeleting,
    modelConfigDeleteError,
    modelConfigDeleteBlocked,
    modelConfigFieldErrors,
    modelConfigsLoadError,
    loadModelConfigs,
    selectModelConfig,
    createModelConfig,
    setModelConfigDraft,
    saveModelConfigDraft,
    discardModelConfigDraft,
    deleteModelConfig,
  } = useModelConfigStore();
  const handleApiFailure = useApiFailureHandler();
  // 类型注册表为表单引用数据,页面本地态即可(无跨页消费)
  const [credentialTypes, setCredentialTypes] = useState<CredentialTypeItem[]>(
    [],
  );

  useEffect(() => {
    void loadModelConfigs().then((result) => {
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
  }, [loadModelConfigs, handleApiFailure]);

  useEffect(() => {
    void fetchAdminCredentialTypes().then((result) => {
      if (result.ok) {
        setCredentialTypes(result.data);
      }
      // 类型清单失败不阻断页面:类型下拉退化为空,保存由服务层校验兜底
    });
  }, []);

  return (
    <ModelConfigPanel
      configs={modelConfigs}
      credentialTypes={credentialTypes}
      selectedId={selectedModelConfigId}
      draft={modelConfigDraft}
      saveError={modelConfigSaveError}
      deleting={modelConfigDeleting}
      deleteError={modelConfigDeleteError}
      deleteBlocked={modelConfigDeleteBlocked}
      fieldErrors={new Set(modelConfigFieldErrors)}
      loadError={modelConfigsLoadError}
      onSelect={selectModelConfig}
      onCreate={() => createModelConfig(t("mc.create"))}
      onDraftChange={setModelConfigDraft}
      onSave={() => void saveModelConfigDraft()}
      onDiscard={discardModelConfigDraft}
      onDelete={() => void deleteModelConfig()}
      onRetry={() => void loadModelConfigs()}
    />
  );
}

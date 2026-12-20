"use client";

import { useEffect } from "react";

import { useApiFailureHandler } from "@/share/api/contract";
import { useAdminAgentsStore } from "@/feature/admin/presentation/store";
import { useModelConfigStore } from "@/feature/model-config/presentation/store";
import { useToolStore } from "@/feature/tool/presentation/store";

export function useAdminAgentsClient() {
  const store = useAdminAgentsStore();
  const { selectedId, loadAgents, loadAgentTools, loadDispatchRules } = store;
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

  return { ...store, modelConfigs, tools };
}

"use client";

import { useEffect, useState } from "react";

import { useAdminAgentsStore } from "@/feature/admin/presentation/store";
import { useGradingBindingStore } from "@/feature/agent-publish/presentation/store";

/** 业务条目注册(当前仅批改一项;扩展新业务在此登记并接绑定通道)。 */
export const BUSINESSES = ["grading"] as const;
export type BusinessKey = (typeof BUSINESSES)[number];

export function useBusinessAssignPanel() {
  const binding = useGradingBindingStore((s) => s.binding);
  const loadError = useGradingBindingStore((s) => s.loadError);
  const saving = useGradingBindingStore((s) => s.saving);
  const saveError = useGradingBindingStore((s) => s.saveError);
  const loadGradingBinding = useGradingBindingStore(
    (s) => s.loadGradingBinding,
  );
  const setGradingBinding = useGradingBindingStore((s) => s.setGradingBinding);
  // agent 全清单:右栏候选源(全部 agent 按发布态分组,绑定不排除预定义)
  const agents = useAdminAgentsStore((s) => s.agents);
  const loadAgents = useAdminAgentsStore((s) => s.loadAgents);
  const [selectedBusiness, setSelectedBusiness] =
    useState<BusinessKey>("grading");
  // 确认弹窗承载的待绑定 agent id(null 即弹窗关)
  const [pendingId, setPendingId] = useState<string | null>(null);

  // 装载编排(同既有区段先例):挂载即装载,失败条承载重试
  useEffect(() => {
    void loadGradingBinding();
  }, [loadGradingBinding]);
  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  const boundAgentId =
    binding?.state === "bound" || binding?.state === "invalid"
      ? (binding.agentId ?? null)
      : null;
  const pendingAgent = agents.find((agent) => agent.id === pendingId);

  return {
    agents,
    loadError,
    saving,
    saveError,
    loadGradingBinding,
    setGradingBinding,
    selectedBusiness,
    setSelectedBusiness,
    pendingId,
    setPendingId,
    boundAgentId,
    pendingAgent,
  };
}

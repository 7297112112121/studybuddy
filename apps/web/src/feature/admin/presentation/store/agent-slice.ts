import type { StateCreator } from "zustand";

import { API_ERROR } from "@/config/error";
import { invalidAgentDraftKeys } from "@/feature/admin/domain/agent-config";
import {
  fetchAdminAgents,
  fetchAdminUpdateAgent,
} from "@/feature/admin/requests";
import { fetchPresetAgents } from "@/feature/preset-agent";
import type { AdminAgentsState, AgentSlice } from "./types";

/** 清单/选中/草稿切片:清单装载(竞态丢弃)、选中还原与草稿保存/放弃编排。 */
export const createAgentSlice: StateCreator<
  AdminAgentsState,
  [],
  [],
  AgentSlice
> = (set, get) => {
  /** 清单读域竞态守卫:单调序号,过期响应整体丢弃。 */
  let agentsLoadSeq = 0;

  return {
    agents: [],
    selectedId: null,
    draft: null,
    saveError: false,
    fieldErrors: [],
    loadError: false,
    loaded: false,
    pendingPresetUpdate: false,
    presetUpdating: false,
    presetUpdateError: null,

    loadAgents: async () => {
      const seq = ++agentsLoadSeq;
      const result = await fetchAdminAgents();
      if (seq !== agentsLoadSeq) return null;
      if (!result.ok) {
        set({ loaded: true, loadError: true });
        return result;
      }
      set({
        // 装载以服务端清单为真源;草稿不随装载还原——跨页面往返保留编辑
        // 中内容,还原/同步只走 selectAgent 与保存/放弃显式动作
        agents: result.data,
        loaded: true,
        loadError: false,
      });
      return result;
    },

    selectAgent: (agentId) => {
      const agent = get().agents.find((item) => item.id === agentId);
      if (!agent) return;
      set({
        selectedId: agentId,
        draft: agent,
        saveError: false,
        fieldErrors: [],
      });
    },

    setDraft: (draft) => set({ draft, fieldErrors: [] }),

    saveDraft: async () => {
      const { agents, selectedId, draft } = get();
      const selected = agents.find((agent) => agent.id === selectedId);
      if (!selected || draft === null) return null;
      // 客户端提交门:界限/交叉约束不过逐字段拦截,不发请求
      const invalidKeys = invalidAgentDraftKeys(draft);
      if (invalidKeys.length > 0) {
        set({ fieldErrors: invalidKeys });
        return null;
      }
      // AXY-65:预定义实例与普通实例同走整表单更新 + 工具集整组替换,
      // 不再走模型换绑白名单分支
      const result = await fetchAdminUpdateAgent(selected.id, {
        name: draft.name,
        systemPrompt: draft.systemPrompt,
        chatConfig: draft.chatConfig,
        modelConfigId: draft.modelConfigId ?? "",
        memoryEnabled: draft.memoryEnabled ?? false,
      });
      if (!result.ok) {
        set({ saveError: true });
        return result;
      }
      const toolsResult = await get().persistAgentTools(selected.id);
      set((state) => ({
        agents: state.agents.map((agent) =>
          agent.id === selectedId ? result.data : agent,
        ),
        draft: result.data,
        saveError: toolsResult === null || !toolsResult.ok,
      }));
      return result;
    },

    discardDraft: () => {
      const { agents, selectedId } = get();
      const agent = agents.find((item) => item.id === selectedId);
      if (!agent) return;
      set({
        draft: agent,
        saveError: false,
        fieldErrors: [],
      });
    },

    requestPresetUpdate: () =>
      set({ pendingPresetUpdate: true, presetUpdateError: null }),

    confirmPresetUpdate: async () => {
      const { agents, selectedId } = get();
      const selected = agents.find((agent) => agent.id === selectedId);
      if (!selected) return null;
      set({ presetUpdating: true, presetUpdateError: null });
      const presetsResult = await fetchPresetAgents();
      if (!presetsResult.ok) {
        set({ presetUpdating: false, presetUpdateError: "failed" });
        return null;
      }
      const preset = presetsResult.data.presets.find(
        (entry) => entry.agentId === selected.id,
      );
      if (!preset) {
        await get().loadAgents();
        set({
          pendingPresetUpdate: false,
          presetUpdating: false,
          presetUpdateError: null,
        });
        return null;
      }
      const result = await fetchAdminUpdateAgent(selected.id, {
        name: preset.name,
        ...(preset.systemPrompt !== undefined
          ? { systemPrompt: preset.systemPrompt }
          : {}),
        ...(preset.chatConfig !== undefined
          ? { chatConfig: preset.chatConfig }
          : {}),
        modelConfigId: selected.modelConfigId ?? "",
        memoryEnabled: selected.memoryEnabled ?? false,
      });
      if (!result.ok) {
        const modelMissing =
          result.error === API_ERROR.INVALID_INPUT &&
          "modelConfigId" in result.fieldErrors;
        set({
          presetUpdating: false,
          presetUpdateError: modelMissing ? "modelMissing" : "failed",
        });
        return result;
      }
      set((state) => ({
        agents: state.agents.map((agent) =>
          agent.id === selected.id ? result.data : agent,
        ),
        draft: result.data,
        pendingPresetUpdate: false,
        presetUpdating: false,
        presetUpdateError: null,
      }));
      return result;
    },

    cancelPresetUpdate: () =>
      set({ pendingPresetUpdate: false, presetUpdateError: null }),
  };
};

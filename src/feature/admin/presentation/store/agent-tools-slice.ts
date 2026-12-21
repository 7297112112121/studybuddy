import type { StateCreator } from "zustand";

import {
  fetchAdminAgentTools,
  fetchAdminUpdateAgentTools,
} from "@/feature/tool/requests";
import type { AdminAgentsState, AgentToolsSlice } from "./types";

/** agent 工具集绑定切片:复选草稿装载/勾选与整组替换提交编排。 */
export const createAgentToolsSlice: StateCreator<
  AdminAgentsState,
  [],
  [],
  AgentToolsSlice
> = (set, get) => ({
  agentToolIds: [],

  loadAgentTools: async (agentId) => {
    const result = await fetchAdminAgentTools(agentId);
    if (!result.ok) return result;
    set({ agentToolIds: result.data.toolIds });
    return result;
  },

  toggleAgentTool: (toolId, checked) =>
    set((state) => ({
      agentToolIds: checked
        ? [...state.agentToolIds, toolId]
        : state.agentToolIds.filter((id) => id !== toolId),
    })),

  persistAgentTools: async (agentId) => {
    // 整组替换:成败都不改本地绑定态,真源归服务端
    return await fetchAdminUpdateAgentTools(agentId, {
      toolIds: get().agentToolIds,
    });
  },
});

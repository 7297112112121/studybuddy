import type { StateCreator } from "zustand";

import {
  fetchAdminSetToolState,
  fetchAdminToolAffectedAgents,
} from "@/feature/tool/requests";
import type { ToolState, ToolToggleSlice } from "./types";

/** 工具级启停切片:启停直置与禁用确认弹窗编排。 */
export const createToolToggleSlice: StateCreator<
  ToolState,
  [],
  [],
  ToolToggleSlice
> = (set, get) => ({
  toolToggling: false,
  kickAgents: null,
  kickLoading: false,
  pendingKickToolId: null,

  toggleToolState: async (tool, enabled) => {
    set({ toolToggling: true });
    if (enabled) {
      // 启用无踢出语义,直置不开确认弹窗
      const result = await fetchAdminSetToolState(tool.id, {
        enabled: true,
        confirmKick: false,
      });
      if (!result.ok) {
        set({ toolToggling: false });
        return result;
      }
      set((state) => ({
        tools: state.tools.map((item) =>
          item.id === tool.id ? result.data : item,
        ),
        toolToggling: false,
        kickAgents: null,
      }));
      return result;
    }
    // 禁用先反查受影响名单(adminToolAffectedAgentsSchema):有绑定开确认
    // 弹窗不提交,无绑定直接禁用
    const affected = await fetchAdminToolAffectedAgents(tool.id);
    if (!affected.ok) {
      set({ toolToggling: false });
      return affected;
    }
    if (affected.data.agents.length > 0) {
      set({
        kickAgents: affected.data.agents,
        kickLoading: false,
        toolToggling: false,
        pendingKickToolId: tool.id,
      });
      return null;
    }
    const result = await fetchAdminSetToolState(tool.id, {
      enabled: false,
      confirmKick: false,
    });
    if (!result.ok) {
      set({ toolToggling: false });
      return result;
    }
    set((state) => ({
      tools: state.tools.map((item) =>
        item.id === tool.id ? result.data : item,
      ),
      toolToggling: false,
    }));
    return result;
  },

  confirmKick: async () => {
    const { selectedToolId, pendingKickToolId, tools } = get();
    // 确认弹窗只承载单个待禁用工具:弹窗承载 id 优先,选中态缺失时
    // 以清单中启用态工具兜底(契约兜底链保留)
    const targetId =
      pendingKickToolId ??
      selectedToolId ??
      tools.find((item) => item.enabled)?.id;
    if (targetId === null || targetId === undefined) return null;
    const result = await fetchAdminSetToolState(targetId, {
      enabled: false,
      confirmKick: true,
    });
    if (!result.ok) {
      set({ toolToggling: false });
      return result;
    }
    set((state) => ({
      tools: state.tools.map((item) =>
        item.id === targetId ? result.data : item,
      ),
      kickAgents: null,
      pendingKickToolId: null,
      toolToggling: false,
    }));
    return result;
  },

  cancelKick: () => set({ kickAgents: null, pendingKickToolId: null }),
});

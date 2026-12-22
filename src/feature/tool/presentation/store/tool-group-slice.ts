import type { StateCreator } from "zustand";

import {
  fetchAdminSetToolGroupState,
  fetchAdminToolGroupAffectedAgents,
} from "@/feature/tool/requests";
import type {
  AdminToolGroupView,
  AdminToolView,
} from "@/feature/tool/validation";
import type { ToolGroupSlice, ToolState } from "./types";

/** 组视图落清单:成员行整组写回 enabled(组视图为成员一致值的单一来源)。 */
function applyGroupState(
  tools: AdminToolView[],
  view: AdminToolGroupView,
): AdminToolView[] {
  const members = new Set(view.memberToolIds);
  return tools.map((tool) =>
    members.has(tool.id) ? { ...tool, enabled: view.enabled } : tool,
  );
}

/** 工具组级启停切片:组启停直置与组踢出确认弹窗编排。 */
export const createToolGroupSlice: StateCreator<
  ToolState,
  [],
  [],
  ToolGroupSlice
> = (set, get) => ({
  groupKickAgents: null,
  groupKickLoading: false,
  pendingKickGroupKey: null,

  toggleGroupState: async (groupKey, enabled) => {
    set({ toolToggling: true });
    if (enabled) {
      const result = await fetchAdminSetToolGroupState(groupKey, {
        enabled: true,
        confirmKick: false,
      });
      if (!result.ok) {
        set({ toolToggling: false });
        return result;
      }
      set((state) => ({
        tools: applyGroupState(state.tools, result.data),
        toolToggling: false,
      }));
      return result;
    }
    // 停用先反查组受影响名单:有绑定开确认弹窗不提交,无绑定直接停用
    set({ groupKickLoading: true });
    const affected = await fetchAdminToolGroupAffectedAgents(groupKey);
    if (!affected.ok) {
      set({ toolToggling: false, groupKickLoading: false });
      return affected;
    }
    if (affected.data.agents.length > 0) {
      set({
        groupKickAgents: affected.data.agents,
        pendingKickGroupKey: groupKey,
        groupKickLoading: false,
        toolToggling: false,
      });
      return null;
    }
    const result = await fetchAdminSetToolGroupState(groupKey, {
      enabled: false,
      confirmKick: false,
    });
    if (!result.ok) {
      set({ toolToggling: false });
      return result;
    }
    set((state) => ({
      tools: applyGroupState(state.tools, result.data),
      toolToggling: false,
    }));
    return result;
  },

  confirmGroupKick: async () => {
    const { pendingKickGroupKey } = get();
    if (pendingKickGroupKey === null) return null;
    const result = await fetchAdminSetToolGroupState(pendingKickGroupKey, {
      enabled: false,
      confirmKick: true,
    });
    if (!result.ok) {
      set({ toolToggling: false });
      return result;
    }
    set((state) => ({
      tools: applyGroupState(state.tools, result.data),
      groupKickAgents: null,
      pendingKickGroupKey: null,
      toolToggling: false,
    }));
    return result;
  },

  cancelGroupKick: () =>
    set({ groupKickAgents: null, pendingKickGroupKey: null }),
});

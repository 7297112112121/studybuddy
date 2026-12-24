import type { StateCreator } from "zustand";

import {
  fetchAdminCreateAgent,
  fetchAdminDeleteAgent,
} from "@/feature/admin/requests";
import type { AdminAgentsState, AgentLifecycleSlice } from "./types";

/** agent 新建/删除生命周期切片:弹窗开合、在途/失败标记与提交编排。 */
export const createAgentLifecycleSlice: StateCreator<
  AdminAgentsState,
  [],
  [],
  AgentLifecycleSlice
> = (set, get) => ({
  createOpen: false,
  creating: false,
  createError: false,
  pendingDeleteId: null,
  deleting: false,
  deleteError: false,

  requestCreate: () => set({ createOpen: true, createError: false }),

  submitCreate: async (input) => {
    set({ creating: true, createError: false });
    const result = await fetchAdminCreateAgent(input);
    if (!result.ok) {
      // 失败留弹窗重试,载荷保留在弹窗内;失败条须随弹窗在场呈现
      set({ creating: false, createError: true, createOpen: true });
      return result;
    }
    // 成功:刷新清单为服务端真源并选中新项(草稿随选中还原)
    await get().loadAgents();
    get().selectAgent(result.data.id);
    set({ creating: false, createOpen: false });
    return result;
  },

  cancelCreate: () => set({ createOpen: false, createError: false }),

  requestDelete: (agentId) =>
    set({ pendingDeleteId: agentId, deleteError: false }),

  confirmDelete: async () => {
    const { pendingDeleteId, selectedId } = get();
    if (pendingDeleteId === null) return null;
    set({ deleting: true, deleteError: false });
    const result = await fetchAdminDeleteAgent(pendingDeleteId);
    if (!result.ok) {
      // 失败留弹窗重试
      set({ deleting: false, deleteError: true });
      return result;
    }
    // 成功:刷新清单为服务端真源;删除的是选中项则清选中与草稿
    await get().loadAgents();
    set((state) => ({
      ...(state.selectedId === pendingDeleteId
        ? { selectedId: null, draft: null, agentToolIds: [] }
        : {}),
      deleting: false,
      pendingDeleteId: null,
    }));
    void selectedId;
    return result;
  },

  cancelDelete: () => set({ pendingDeleteId: null, deleteError: false }),
});

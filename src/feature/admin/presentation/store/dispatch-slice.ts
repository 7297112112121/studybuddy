import type { StateCreator } from "zustand";

import {
  fetchCreateDispatchRule,
  fetchDeleteDispatchRule,
  fetchDispatchRules,
  fetchSetDispatchRuleEnabled,
} from "@/feature/dispatch/requests";
import type { AdminAgentsState, DispatchSlice } from "./types";

/** 投送规则切片:清单装载与新建/启停/删除弹窗编排。 */
export const createDispatchSlice: StateCreator<
  AdminAgentsState,
  [],
  [],
  DispatchSlice
> = (set, get) => ({
  dispatchRules: [],
  dispatchLoaded: false,
  dispatchLoadError: false,
  dispatchCreateOpen: false,
  dispatchCreating: false,
  dispatchError: false,
  pendingDispatchToggle: null,
  dispatchToggling: false,
  dispatchToggleError: false,
  pendingDispatchDeleteId: null,
  dispatchDeleting: false,
  dispatchDeleteError: false,

  loadDispatchRules: async (agentId) => {
    const result = await fetchDispatchRules(agentId);
    if (!result.ok) {
      set({ dispatchLoaded: true, dispatchLoadError: true });
      return result;
    }
    set({
      dispatchRules: result.data,
      dispatchLoaded: true,
      dispatchLoadError: false,
    });
    return result;
  },

  requestDispatchCreate: () =>
    set({ dispatchCreateOpen: true, dispatchError: false }),

  submitDispatchCreate: async (input) => {
    const { selectedId } = get();
    if (selectedId === null) return null;
    set({ dispatchCreating: true, dispatchError: false });
    // agentId 以选中项为准,不信任弹窗载荷携带值
    const result = await fetchCreateDispatchRule({
      ...input,
      agentId: selectedId,
    });
    if (!result.ok) {
      // 失败留弹窗重试,载荷保留在弹窗内
      set({
        dispatchCreating: false,
        dispatchError: true,
        dispatchCreateOpen: true,
      });
      return result;
    }
    // 成功:刷新清单为服务端真源并收弹窗
    await get().loadDispatchRules(selectedId);
    set({ dispatchCreating: false, dispatchCreateOpen: false });
    return result;
  },

  cancelDispatchCreate: () =>
    set({ dispatchCreateOpen: false, dispatchError: false }),

  requestDispatchToggle: (ruleId, enabled) =>
    set({
      pendingDispatchToggle: { ruleId, enabled },
      dispatchToggleError: false,
    }),

  confirmDispatchToggle: async () => {
    const { pendingDispatchToggle, selectedId } = get();
    if (pendingDispatchToggle === null) return null;
    set({ dispatchToggling: true, dispatchToggleError: false });
    const result = await fetchSetDispatchRuleEnabled(
      pendingDispatchToggle.ruleId,
      pendingDispatchToggle.enabled,
    );
    if (!result.ok) {
      // 失败留弹窗重试
      set({ dispatchToggling: false, dispatchToggleError: true });
      return result;
    }
    // 成功:刷新清单为服务端真源并收弹窗
    if (selectedId !== null) {
      await get().loadDispatchRules(selectedId);
    }
    set({ dispatchToggling: false, pendingDispatchToggle: null });
    return result;
  },

  cancelDispatchToggle: () =>
    set({ pendingDispatchToggle: null, dispatchToggleError: false }),

  requestDispatchDelete: (ruleId) =>
    set({ pendingDispatchDeleteId: ruleId, dispatchDeleteError: false }),

  confirmDispatchDelete: async () => {
    const { pendingDispatchDeleteId, selectedId } = get();
    if (pendingDispatchDeleteId === null) return null;
    set({ dispatchDeleting: true, dispatchDeleteError: false });
    const result = await fetchDeleteDispatchRule(pendingDispatchDeleteId);
    if (!result.ok) {
      // 失败留弹窗重试
      set({ dispatchDeleting: false, dispatchDeleteError: true });
      return result;
    }
    // 成功:刷新清单为服务端真源并收弹窗
    if (selectedId !== null) {
      await get().loadDispatchRules(selectedId);
    }
    set({ dispatchDeleting: false, pendingDispatchDeleteId: null });
    return result;
  },

  cancelDispatchDelete: () =>
    set({ pendingDispatchDeleteId: null, dispatchDeleteError: false }),
});

"use client";

/**
 * 发布域客户端数据持有层(批改绑定切片,AXY-51):绑定视图、可选清单、
 * 装载失败态、保存在途/失败态。action 调请求层取数写自身(ADR-0033);
 * 失败分支不抛出,契约结果失败臂收敛为状态(UNAUTHORIZED 归装载失败,
 * TARGET_INVALID 归保存失败条)。
 */
import { create } from "zustand";

import {
  fetchAdminGradingBinding,
  fetchAdminSetGradingBinding,
} from "@/feature/agent-publish/requests";
import type {
  GradingBindingOptionView,
  GradingBindingStateView,
} from "@/feature/agent-publish/validation";

export type GradingBindingState = {
  /** 绑定状态视图;null=未装载(初始态)。 */
  binding: GradingBindingStateView | null;
  /** 全平台已发布可选清单(D-02,不分属主)。 */
  options: GradingBindingOptionView[];
  loadError: boolean;
  /** 保存请求在途(确认钮禁用防双发)。 */
  saving: boolean;
  /** 保存失败标记(区段失败条)。 */
  saveError: boolean;
  loadGradingBinding: () => Promise<void>;
  setGradingBinding: (agentId: string) => Promise<void>;
};

export const useGradingBindingStore = create<GradingBindingState>()((set) => ({
  binding: null,
  options: [],
  loadError: false,
  saving: false,
  saveError: false,

  /** 清单装载:成功写 binding/options 清失败态,失败置 loadError(S-01/S-08)。 */
  loadGradingBinding: async () => {
    const result = await fetchAdminGradingBinding();
    if (result.ok) {
      set({
        binding: result.data.binding,
        options: result.data.options,
        loadError: false,
      });
    } else {
      set({ loadError: true });
    }
  },

  /** 保存编排:置在途禁点 → 成功写视图清态 → 失败臂收敛 saveError
   *  (S-05/S-04;绑定行变更由服务端单行 upsert 承载,本切片只收敛呈现)。 */
  setGradingBinding: async (agentId: string) => {
    set({ saving: true, saveError: false });
    const result = await fetchAdminSetGradingBinding({ agentId });
    if (result.ok) {
      set({
        saving: false,
        saveError: false,
        binding: result.data.binding,
        options: result.data.options,
      });
      return;
    }
    set({ saving: false, saveError: true });
  },
}));

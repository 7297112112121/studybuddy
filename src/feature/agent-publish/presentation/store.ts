"use client";

/**
 * 发布域客户端数据持有层(批改绑定切片,AXY-51):绑定视图、可选清单、
 * 装载失败态、保存在途/失败态。action 调请求层取数写自身(ADR-0033);
 * 失败分支不抛出,契约结果失败臂收敛为状态(UNAUTHORIZED 归装载失败)。
 */
import { create } from "zustand";

import type {
  GradingBindingOptionView,
  GradingBindingStateView,
} from "@/feature/agent-publish/validation";

export type GradingBindingState = {
  /** 绑定状态视图;null=未装载(骨架初始态)。 */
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

  /** 清单装载:成功写 binding/options 清失败态,失败置 loadError。 */
  loadGradingBinding: async () => {
    // TODO(AXY-51): 实现归 plan_and_implement——fetchAdminGradingBinding 装载编排
    throw new Error("NOT_IMPLEMENTED");
  },

  /** 保存编排:置在途禁点 → 成功写 binding 清态 → 失败臂收敛 saveError。 */
  setGradingBinding: async (_agentId: string) => {
    // TODO(AXY-51): 实现归 plan_and_implement——fetchAdminSetGradingBinding 保存编排
    throw new Error("NOT_IMPLEMENTED");
  },
}));

"use client";

/**
 * 预定义域客户端数据持有层(preset 切片):预定义清单、装载失败态、
 * 添加在途/失败态。action 调请求层(fetchPresetAgents/fetchPresetAddInstance)
 * 取数写自身(ADR-0033);添加成功后由 admin 域 loadAgents() 刷新既有列表
 * (接线在组合层)。实现归编码期。
 */
import { create } from "zustand";

import type { PresetAgentView } from "@/feature/preset-agent/validation";

export type PresetAgentsState = {
  presets: PresetAgentView[];
  loadError: boolean;
  /** 添加请求在途的 presetId(null=无在途),按钮禁点防双发(S-14)。 */
  addingPresetId: string | null;
  /** 添加失败的 presetId(行内错误条,null=无),可重试。 */
  addErrorPresetId: string | null;
  loadPresetAgents: () => Promise<void>;
  addPresetInstance: (presetId: string) => Promise<void>;
};

export const usePresetAgentsStore = create<PresetAgentsState>()(() => ({
  presets: [],
  loadError: false,
  addingPresetId: null,
  addErrorPresetId: null,

  loadPresetAgents: async () => {
    // TODO(AXY-50 编码期):fetchPresetAgents 成功写 presets 清空
    // loadError;失败置 loadError(错误条+重试,S-12)。
    throw new Error("NOT_IMPLEMENTED");
  },

  addPresetInstance: async (presetId: string) => {
    // TODO(AXY-50 编码期):置 addingPresetId → fetchPresetAddInstance;
    // 成功清 adding/addError 并触发 admin 域清单刷新(组合层接线);
    // PRESET_ALREADY_ADDED 归已添加态,其余失败置 addErrorPresetId
    // (行内红字可重试,S-05/S-11/S-14)。
    throw new Error("NOT_IMPLEMENTED");
  },
}));

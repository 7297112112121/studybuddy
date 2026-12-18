"use client";

/**
 * 预定义域客户端数据持有层(preset 切片):预定义清单、装载失败态、
 * 添加在途/失败态。action 调请求层取数写自身(ADR-0033);添加成功后
 * 由 admin 域 loadAgents() 刷新既有列表(接线在组合层)。失败分支:
 * 不抛出,契约结果失败臂收敛为状态(UNAUTHORIZED 归装载失败,重试链
 * 经统一失败分支在组合层承接)。
 */
import { create } from "zustand";

import { PRESET_ERROR } from "@/feature/preset-agent/error";
import {
  fetchPresetAddInstance,
  fetchPresetAgents,
} from "@/feature/preset-agent/requests";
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

export const usePresetAgentsStore = create<PresetAgentsState>()((set) => ({
  presets: [],
  loadError: false,
  addingPresetId: null,
  addErrorPresetId: null,

  /** 清单装载:成功写 presets 清失败态,失败置 loadError(S-01/S-12)。 */
  loadPresetAgents: async () => {
    const result = await fetchPresetAgents();
    if (result.ok) {
      set({ presets: result.data.presets, loadError: false });
    } else {
      set({ loadError: true });
    }
  },

  /**
   * 添加编排:置在途禁点(S-14)→ 成功清态并把该条目转已添加;
   * 防重拒绝归已添加态(BR-02 呈现);其余失败置行内失败条(S-05/S-11)。
   */
  addPresetInstance: async (presetId: string) => {
    set({ addingPresetId: presetId, addErrorPresetId: null });
    const result = await fetchPresetAddInstance(presetId);
    if (result.ok) {
      set((state) => ({
        addingPresetId: null,
        presets: state.presets.map((preset) =>
          preset.presetId === presetId
            ? { ...preset, added: true, agentId: result.data.agentId }
            : preset,
        ),
      }));
      return;
    }
    if (result.error === PRESET_ERROR.PRESET_ALREADY_ADDED) {
      set((state) => ({
        addingPresetId: null,
        presets: state.presets.map((preset) =>
          preset.presetId === presetId ? { ...preset, added: true } : preset,
        ),
      }));
      return;
    }
    set({ addingPresetId: null, addErrorPresetId: presetId });
  },
}));

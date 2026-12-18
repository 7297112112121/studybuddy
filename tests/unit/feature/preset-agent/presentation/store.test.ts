/**
 * 预定义域 store 切片单测(feature/preset-agent/presentation/store):
 * vi.stubGlobal 桩 fetch(相邻依赖),证清单装载写自身、失败态、添加
 * 在途/失败态编排;场景 S-01/S-02/S-05/S-11/S-12。预期全红(action
 * 实现未落地)。
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import { usePresetAgentsStore } from "@/feature/preset-agent/presentation/store";

const fetchMock = vi.hoisted(() => vi.fn());

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  usePresetAgentsStore.setState(usePresetAgentsStore.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadPresetAgents 清单装载", () => {
  it("装载成功写 presets 清单并清失败态(S-01)", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          presets: [
            {
              presetId: "helper-agent",
              name: "助手甲",
              description: "说明",
              added: false,
            },
          ],
        },
      }),
    });
    await usePresetAgentsStore.getState().loadPresetAgents();
    expect(usePresetAgentsStore.getState().presets).toHaveLength(1);
    expect(usePresetAgentsStore.getState().loadError).toBe(false);
  });

  it("装载失败置 loadError 不抛出(S-12)", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ ok: false, error: "LOAD_FAILED" }),
    });
    await usePresetAgentsStore.getState().loadPresetAgents();
    expect(usePresetAgentsStore.getState().loadError).toBe(true);
    expect(usePresetAgentsStore.getState().presets).toEqual([]);
  });
});

describe("addPresetInstance 添加编排", () => {
  it("添加成功清在途与失败态(S-02)", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, data: { agentId: "agt-new-1" } }),
    });
    await usePresetAgentsStore.getState().addPresetInstance("helper-agent");
    expect(usePresetAgentsStore.getState().addingPresetId).toBeNull();
    expect(usePresetAgentsStore.getState().addErrorPresetId).toBeNull();
  });

  it("添加成功把命中条目转已添加并回实例 id(AXY-50 编码期补,覆盖映射真臂)", async () => {
    usePresetAgentsStore.setState({
      presets: [
        {
          presetId: "helper-agent",
          name: "甲",
          description: "d",
          added: false,
        },
        { presetId: "other", name: "乙", description: "d", added: false },
      ],
    });
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, data: { agentId: "agt-new-1" } }),
    });
    await usePresetAgentsStore.getState().addPresetInstance("helper-agent");
    const presets = usePresetAgentsStore.getState().presets;
    expect(presets[0]).toEqual({
      presetId: "helper-agent",
      name: "甲",
      description: "d",
      added: true,
      agentId: "agt-new-1",
    });
    expect(presets[1]?.added).toBe(false);
  });

  it("防重拒绝归已添加态不清失败态(BR-02 呈现,S-05)", async () => {
    usePresetAgentsStore.setState({
      presets: [
        {
          presetId: "helper-agent",
          name: "甲",
          description: "d",
          added: false,
        },
      ],
    });
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ ok: false, error: "PRESET_ALREADY_ADDED" }),
    });
    await usePresetAgentsStore.getState().addPresetInstance("helper-agent");
    const state = usePresetAgentsStore.getState();
    expect(state.addingPresetId).toBeNull();
    expect(state.addErrorPresetId).toBeNull();
    expect(state.presets[0]?.added).toBe(true);
  });

  it("添加失败置该条目行内失败态并清在途(S-05/S-11)", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ ok: false, error: "SAVE_FAILED" }),
    });
    await usePresetAgentsStore.getState().addPresetInstance("helper-agent");
    expect(usePresetAgentsStore.getState().addErrorPresetId).toBe(
      "helper-agent",
    );
    expect(usePresetAgentsStore.getState().addingPresetId).toBeNull();
  });
});

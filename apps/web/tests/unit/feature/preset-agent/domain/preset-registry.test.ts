/**
 * 预定义域 registry 解析单测(feature/preset-agent/domain/preset-registry):
 * 桩接定义文件(@/config/preset-agents,相邻依赖),证有效条目保序保留、
 * 失配条目剔除归集与全失配空清单(BR-06/AC-6 链);场景 S-01/S-10。
 * 预期全红(解析实现未落地)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { presetAgentsState } = vi.hoisted(() => ({
  presetAgentsState: { list: [] as unknown[] },
}));

vi.mock("@/config/preset-agents", () => ({
  get PRESET_AGENTS() {
    return presetAgentsState.list;
  },
}));

import { parsePresetRegistry } from "@/feature/preset-agent/domain/preset-registry";

beforeEach(() => {
  presetAgentsState.list = [];
});

/** 有效条目基座:字段合法,按需覆盖。 */
function validEntry(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    presetId: "helper-agent",
    name: "助手甲",
    description: "一句话说明占位",
    ...overrides,
  };
}

describe("parsePresetRegistry", () => {
  it("全部条目合法时按文件顺序原样保留", () => {
    presetAgentsState.list = [
      validEntry(),
      validEntry({ presetId: "b-helper", name: "助手乙" }),
    ];
    const parsed = parsePresetRegistry();
    expect(parsed.presets.map((p) => p.presetId)).toEqual([
      "helper-agent",
      "b-helper",
    ]);
    expect(parsed.invalid).toEqual([]);
  });

  it("失配条目被剔除并归集,可用项保持文件顺序", () => {
    presetAgentsState.list = [
      validEntry(),
      validEntry({ presetId: "Bad_Id" }),
      validEntry({ presetId: "c-helper", name: "" }),
      validEntry({ presetId: "d-helper" }),
    ];
    const parsed = parsePresetRegistry();
    expect(parsed.presets.map((p) => p.presetId)).toEqual([
      "helper-agent",
      "d-helper",
    ]);
    expect(parsed.invalid.map((i) => i.presetId)).toEqual([
      "Bad_Id",
      "c-helper",
    ]);
  });

  it("全部条目失配时清单为空且失配归集非空", () => {
    presetAgentsState.list = [validEntry({ presetId: "Bad_Id" })];
    const parsed = parsePresetRegistry();
    expect(parsed.presets).toEqual([]);
    expect(parsed.invalid).toHaveLength(1);
  });
});

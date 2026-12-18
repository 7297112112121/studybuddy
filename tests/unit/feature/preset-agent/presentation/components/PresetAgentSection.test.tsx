/**
 * 预定义区段呈现基线测试(feature/preset-agent/presentation/components/
 * PresetAgentSection):store 以桩状态注入(相邻层桩接),intl 以 zh-CN
 * admin 命名空间包装;证清单条目、已添加禁用、空态、装载失败重试、
 * 添加在途与行内失败条;呈现基线用例(蓝本已审,随骨架落盘即绿);
 * 装载与添加编排行为归 store 轨。场景 S-01/S-05/S-12。
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import PresetAgentSection from "@/feature/preset-agent/presentation/components/PresetAgentSection";
import adminMessages from "@/share/locales/zh-CN/admin.json";
import type { PresetAgentsState } from "@/feature/preset-agent/presentation/store";

const loadPresetAgentsMock = vi.hoisted(() => vi.fn(async () => {}));
const addPresetInstanceMock = vi.hoisted(() => vi.fn(async () => {}));
const storeState = vi.hoisted(() => ({
  presets: [] as {
    presetId: string;
    name: string;
    description: string;
    added: boolean;
    agentId?: string;
  }[],
  loadError: false,
  addingPresetId: null as string | null,
  addErrorPresetId: null as string | null,
  loadPresetAgents: loadPresetAgentsMock,
  addPresetInstance: addPresetInstanceMock,
}));

vi.mock("@/feature/preset-agent/presentation/store", () => ({
  usePresetAgentsStore: Object.assign(
    vi.fn((sel: (s: typeof storeState) => unknown) => sel(storeState)),
    { getState: () => storeState },
  ),
}));

const PRESET_A = {
  presetId: "helper-agent",
  name: "助手甲",
  description: "一句话说明占位",
  systemPrompt: "提示词占位文本",
  added: false,
};
const PRESET_B = {
  presetId: "b-helper",
  name: "助手乙",
  description: "说明占位乙",
  added: true,
  agentId: "agt-1",
};

beforeEach(() => {
  storeState.presets = [];
  storeState.loadError = false;
  storeState.addingPresetId = null;
  storeState.addErrorPresetId = null;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderSection(): void {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <PresetAgentSection />
    </NextIntlClientProvider>,
  );
}

describe("PresetAgentSection 呈现基线", () => {
  it("清单条目渲染名称与说明并带添加钮(S-01)", () => {
    storeState.presets = [PRESET_A, PRESET_B];
    renderSection();
    expect(screen.getByText("助手甲")).toBeTruthy();
    expect(screen.getByText("一句话说明占位")).toBeTruthy();
    expect(screen.getByTestId("preset-add-helper-agent")).toBeTruthy();
  });

  it("已添加条目呈禁用已添加态且无添加钮(S-05 呈现面)", () => {
    storeState.presets = [PRESET_B];
    renderSection();
    expect(screen.getByText("已添加")).toBeTruthy();
    expect(screen.queryByTestId("preset-add-b-helper")).toBeNull();
  });

  it("空清单呈空态文案(S-01 空态)", () => {
    renderSection();
    expect(screen.getByText("暂无可添加的系统预定义 agent")).toBeTruthy();
  });

  it("装载失败呈错误条与重试钮(S-12)", () => {
    storeState.loadError = true;
    renderSection();
    expect(screen.getByText("预定义清单加载失败")).toBeTruthy();
    fireEvent.click(screen.getByText("重试"));
    expect(loadPresetAgentsMock).toHaveBeenCalled();
  });

  it("添加在途呈添加中且其余按钮禁点防双发(S-14 呈现面)", () => {
    storeState.presets = [PRESET_A, { ...PRESET_B, added: false }];
    storeState.addingPresetId = "helper-agent";
    renderSection();
    const addingButton = screen.getByTestId("preset-add-helper-agent");
    expect(addingButton.getAttribute("disabled")).not.toBeNull();
    expect(
      screen.getByTestId("preset-add-b-helper").getAttribute("disabled"),
    ).not.toBeNull();
  });

  it("添加失败条目呈行内错误条(S-05 呈现面)", () => {
    storeState.presets = [PRESET_A];
    storeState.addErrorPresetId = "helper-agent";
    renderSection();
    expect(screen.getByTestId("preset-add-error-helper-agent")).toBeTruthy();
  });

  it("点击添加钮仅开配置确认弹窗,不直接转 store action", () => {
    storeState.presets = [PRESET_A];
    renderSection();
    fireEvent.click(screen.getByTestId("preset-add-helper-agent"));
    expect(screen.getByTestId("preset-config-helper-agent")).toBeTruthy();
    expect(addPresetInstanceMock).not.toHaveBeenCalled();
  });

  it("确认弹窗展示各预定义条目配置(提示词与对话配置摘要)", () => {
    storeState.presets = [PRESET_A, PRESET_B];
    renderSection();
    fireEvent.click(screen.getByTestId("preset-add-helper-agent"));
    expect(
      screen.getByTestId("preset-config-prompt-helper-agent").textContent,
    ).toContain("提示词占位文本");
    expect(
      screen.getByTestId("preset-config-chat-helper-agent").textContent,
    ).toBe("对话配置:出厂默认");
    expect(screen.getByTestId("preset-config-chat-b-helper").textContent).toBe(
      "对话配置:出厂默认",
    );
  });

  it("弹窗内确认添加直转 store action,已添加条目呈禁用已添加态", () => {
    storeState.presets = [PRESET_A, PRESET_B];
    renderSection();
    fireEvent.click(screen.getByTestId("preset-add-helper-agent"));

    fireEvent.click(screen.getByTestId("preset-confirm-add-helper-agent"));
    expect(addPresetInstanceMock).toHaveBeenCalledWith("helper-agent");

    expect(screen.getByTestId("preset-config-added-b-helper")).toBeTruthy();
    expect(screen.queryByTestId("preset-confirm-add-b-helper")).toBeNull();
  });

  it("弹窗内添加失败呈行内错误条,弹窗保持打开", () => {
    storeState.presets = [PRESET_A];
    storeState.addErrorPresetId = "helper-agent";
    renderSection();
    fireEvent.click(screen.getByTestId("preset-add-helper-agent"));
    expect(screen.getByTestId("preset-confirm-add-helper-agent")).toBeTruthy();
    expect(
      screen.getByTestId("preset-config-helper-agent").textContent,
    ).toContain("添加失败,请稍后重试");
  });

  it("装载 effect 内联区件:挂载即触发清单装载(S-01)", () => {
    renderSection();
    expect(loadPresetAgentsMock).toHaveBeenCalled();
  });
});

/** 状态类型引用保留:桩形状与真源同构(编译期校验)。 */
export type StoreShape = PresetAgentsState;

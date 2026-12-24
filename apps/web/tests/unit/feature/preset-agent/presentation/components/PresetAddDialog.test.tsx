/**
 * 预定义 agent 添加弹窗呈现基线测试(feature/preset-agent/presentation/
 * components/PresetAddDialog):store 以桩状态注入,intl 以 zh-CN admin
 * 命名空间包装;证开弹窗即装载、条目配置预览、已添加禁用、确认添加转
 * store 并回调刷新、失败行内条、装载失败重试与关闭;添加编排行为归
 * store 轨。场景 S-01/S-05/S-12/S-14。
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import PresetAddDialog from "@/feature/preset-agent/presentation/components/PresetAddDialog";
import adminMessages from "@/share/locales/zh-CN/admin.json";

const loadPresetAgentsMock = vi.hoisted(() => vi.fn(async () => {}));
const addPresetInstanceMock = vi.hoisted(() => vi.fn(async () => {}));
const storeState = vi.hoisted(() => ({
  presets: [] as {
    presetId: string;
    name: string;
    description: string;
    added: boolean;
    systemPrompt?: string;
    chatConfig?: unknown;
    agentId?: string;
  }[],
  loadError: false,
  addingPresetId: null as string | null,
  addErrorPresetId: null as string | null,
  loadPresetAgents: loadPresetAgentsMock,
  addPresetInstance: addPresetInstanceMock,
}));

vi.mock("@/feature/preset-agent/presentation/store", () => ({
  usePresetAgentsStore: vi.fn((sel: (s: typeof storeState) => unknown) =>
    sel(storeState),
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

function renderDialog(
  overrides: {
    open?: boolean;
    onClose?: () => void;
    onAdded?: () => void;
  } = {},
): { onClose: () => void; onAdded: () => void } {
  const onClose = overrides.onClose ?? vi.fn();
  const onAdded = overrides.onAdded ?? vi.fn();
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <PresetAddDialog
        open={overrides.open ?? true}
        onClose={onClose}
        onAdded={onAdded}
      />
    </NextIntlClientProvider>,
  );
  return { onClose, onAdded };
}

describe("PresetAddDialog 呈现基线", () => {
  it("open=true 即装载并呈现弹窗标题与条目配置", () => {
    storeState.presets = [PRESET_A];
    renderDialog();

    expect(loadPresetAgentsMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("系统预定义 agent")).toBeTruthy();
    expect(screen.getByTestId("preset-config-helper-agent")).toBeTruthy();
    expect(screen.getByText("一句话说明占位")).toBeTruthy();
    expect(
      screen.getByTestId("preset-config-prompt-helper-agent"),
    ).toBeTruthy();
    expect(
      screen.getByTestId("preset-config-chat-helper-agent").textContent,
    ).toContain("出厂默认");
  });

  it("open=false 不呈现弹窗且不装载", () => {
    renderDialog({ open: false });

    expect(screen.queryByText("系统预定义 agent")).toBeNull();
    expect(loadPresetAgentsMock).not.toHaveBeenCalled();
  });

  it("已添加条目呈禁用徽标,无确认钮;未添加条目呈确认钮", () => {
    storeState.presets = [PRESET_A, PRESET_B];
    renderDialog();

    expect(screen.getByTestId("preset-config-added-b-helper")).toBeTruthy();
    expect(screen.queryByTestId("preset-confirm-add-b-helper")).toBeNull();
    expect(screen.getByTestId("preset-confirm-add-helper-agent")).toBeTruthy();
  });

  it("确认添加转 store 动作并回调 onAdded 供刷新清单", async () => {
    storeState.presets = [PRESET_A];
    const { onAdded } = renderDialog();

    fireEvent.click(screen.getByTestId("preset-confirm-add-helper-agent"));
    await vi.waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
    expect(addPresetInstanceMock).toHaveBeenCalledWith("helper-agent");
  });

  it("失败行内条呈现且弹窗保持", () => {
    storeState.presets = [PRESET_A];
    storeState.addErrorPresetId = "helper-agent";
    renderDialog();

    expect(screen.getByTestId("preset-add-error-helper-agent")).toBeTruthy();
    expect(screen.getByText("系统预定义 agent")).toBeTruthy();
  });

  it("装载失败条呈现并可重试", () => {
    storeState.loadError = true;
    renderDialog();

    expect(screen.getByTestId("preset-dialog-load-error")).toBeTruthy();
    fireEvent.click(screen.getByText("重试"));
    expect(loadPresetAgentsMock).toHaveBeenCalledTimes(2);
  });

  it("关闭钮转 onClose", () => {
    const { onClose } = renderDialog();

    fireEvent.click(screen.getByText("关闭"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

/**
 * 批改绑定区段呈现基线测试(feature/agent-publish/presentation/components/
 * GradingBindingSection):store 以桩状态注入(相邻层桩接),intl 以 zh-CN
 * admin 命名空间包装;证空闲/未绑定/已绑定/已失效标记/空态/可选清单/
 * 保存失败条/装载失败重试/确认弹窗接线(BR-06);呈现基线用例(蓝本同
 * PresetAgentSection 形,随骨架落盘即绿);装载与保存编排行为归 store 轨。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import GradingBindingSection from "@/feature/agent-publish/presentation/components/GradingBindingSection";
import adminMessages from "@/share/locales/zh-CN/admin.json";
import type { GradingBindingState } from "@/feature/agent-publish/presentation/store";

const loadGradingBindingMock = vi.hoisted(() => vi.fn(async () => {}));
const setGradingBindingMock = vi.hoisted(() => vi.fn(async () => {}));
const storeState = vi.hoisted(() => ({
  binding: null as GradingBindingState["binding"],
  options: [] as GradingBindingState["options"],
  loadError: false,
  saving: false,
  saveError: false,
  loadGradingBinding: loadGradingBindingMock,
  setGradingBinding: setGradingBindingMock,
}));

vi.mock("@/feature/agent-publish/presentation/store", () => ({
  useGradingBindingStore: Object.assign(
    vi.fn((sel: (s: typeof storeState) => unknown) => sel(storeState)),
    { getState: () => storeState },
  ),
}));

function renderSection() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <GradingBindingSection />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  storeState.binding = null;
  storeState.options = [];
  storeState.loadError = false;
  storeState.saving = false;
  storeState.saveError = false;
  loadGradingBindingMock.mockClear();
  setGradingBindingMock.mockClear();
});

afterEach(() => {
  cleanup();
});

describe("状态呈现(呈现基线)", () => {
  it("未装载时空闲占位呈现", () => {
    renderSection();
    expect(screen.getByTestId("grading-binding-idle")).toBeTruthy();
  });

  it("未绑定态提示呈现", () => {
    storeState.binding = { state: "unbound" };
    renderSection();
    expect(screen.getByTestId("grading-binding-unbound")).toBeTruthy();
  });

  it("已绑定态呈现当前绑定 agent 名称", () => {
    storeState.binding = {
      state: "bound",
      agentId: "agt-1",
      agentName: "批改助手",
    };
    renderSection();
    expect(screen.getByTestId("grading-binding-bound").textContent).toContain(
      "批改助手",
    );
  });

  it("失效态呈现已失效标记与既有名称", () => {
    storeState.binding = {
      state: "invalid",
      agentId: "agt-2",
      agentName: "旧助手",
    };
    renderSection();
    expect(screen.getByTestId("grading-binding-invalid-badge")).toBeTruthy();
    expect(screen.getByTestId("grading-binding-invalid").textContent).toContain(
      "旧助手",
    );
  });

  it("失效态 agent 已删时名称回落占位文案", () => {
    storeState.binding = { state: "invalid", agentId: "agt-3" };
    renderSection();
    expect(screen.getByTestId("grading-binding-invalid").textContent).toContain(
      adminMessages.gradingBinding.agentMissing,
    );
  });

  it("保存失败条以 alert 呈现", () => {
    storeState.binding = { state: "unbound" };
    storeState.saveError = true;
    renderSection();
    expect(screen.getByTestId("grading-binding-save-error")).toBeTruthy();
  });

  it("装载失败条与重试按钮呈现", () => {
    storeState.loadError = true;
    renderSection();
    expect(screen.getByTestId("grading-binding-load-error")).toBeTruthy();
    // 挂载装载与重试装载分开计数:清掉挂载效应调用后,重试恰触发一次
    loadGradingBindingMock.mockClear();
    fireEvent.click(
      screen.getByRole("button", { name: adminMessages.gradingBinding.retry }),
    );
    expect(loadGradingBindingMock).toHaveBeenCalledTimes(1);
  });
});

describe("可选清单与空态(呈现基线)", () => {
  it("已绑定但清单为空时空态提示呈现(AC-5)", () => {
    storeState.binding = {
      state: "bound",
      agentId: "agt-1",
      agentName: "批改助手",
    };
    renderSection();
    expect(screen.getByTestId("grading-binding-empty")).toBeTruthy();
  });

  it("可选清单逐条呈现为可点按钮", () => {
    storeState.binding = { state: "unbound" };
    storeState.options = [
      { agentId: "agt-a", agentName: "助手甲" },
      { agentId: "agt-b", agentName: "助手乙" },
    ];
    renderSection();
    expect(screen.getByTestId("grading-binding-options").children).toHaveLength(
      2,
    );
    expect(screen.getByTestId("grading-binding-option-agt-a").textContent).toBe(
      "助手甲",
    );
  });
});

describe("确认弹窗接线(BR-06 呈现面)", () => {
  it("点击清单条目打开确认弹窗,确认上抛待绑定 agent id", () => {
    storeState.binding = { state: "unbound" };
    storeState.options = [{ agentId: "agt-a", agentName: "助手甲" }];
    renderSection();

    fireEvent.click(screen.getByTestId("grading-binding-option-agt-a"));
    fireEvent.click(screen.getByTestId("grading-binding-confirm"));

    expect(setGradingBindingMock).toHaveBeenCalledWith("agt-a");
  });
});

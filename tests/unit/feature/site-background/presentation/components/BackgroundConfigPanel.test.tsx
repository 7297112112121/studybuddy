/**
 * 页面背景管理面板客户端边界测试(store 桩):装载编排调持有层 action、
 * 装载/失败/就绪三态呈现、候选与开关事件直转 action;持有层编排语义归
 * store 测试,呈现细节不在此重复。
 * AXY-61:界面风格选择呈现与当前徽标为骨架已画部分,选择→确认→提交
 * 交互在设计期未接线,相关用例预期红(实现缺失型)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import BackgroundConfigPanel from "@/feature/site-background/presentation/components/BackgroundConfigPanel";
import adminMessages from "@/share/locales/zh-CN/admin.json";
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

const backgroundStore = vi.hoisted(() => ({
  config: null as SiteBackgroundConfigView | null,
  loading: false,
  saving: false,
  error: null as string | null,
  loadConfig: vi.fn(),
  updateCandidate: vi.fn(),
  updateAnimationEnabled: vi.fn(),
  updateSkin: vi.fn(),
}));

vi.mock("@/feature/site-background/presentation/store", () => ({
  // 选择器感知桩:整态订阅回全对象,选择器订阅回所选字段;静态 getState
  // 与真 store API 对齐(组件提交链读取最新态判定失败与否)
  useSiteBackgroundStore: Object.assign(
    (selector?: (state: typeof backgroundStore) => unknown) =>
      selector ? selector(backgroundStore) : backgroundStore,
    { getState: () => backgroundStore },
  ),
}));

function renderPanel() {
  return render(
    <NextIntlClientProvider messages={{ admin: adminMessages }} locale="zh-CN">
      <BackgroundConfigPanel />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  backgroundStore.config = null;
  backgroundStore.loading = false;
  backgroundStore.error = null;
  backgroundStore.loadConfig.mockReset();
  backgroundStore.updateCandidate.mockReset();
  backgroundStore.updateAnimationEnabled.mockReset();
  backgroundStore.updateSkin.mockReset();
});

afterEach(cleanup);

describe("BackgroundConfigPanel 装载编排", () => {
  it("挂载即调持有层装载 action", () => {
    renderPanel();
    expect(backgroundStore.loadConfig).toHaveBeenCalledTimes(1);
  });

  it("装载中且无配置呈现装载态", () => {
    backgroundStore.loading = true;
    renderPanel();
    expect(screen.getByTestId("background-loading")).not.toBeNull();
  });

  it("装载结束仍无配置呈现失败态", () => {
    renderPanel();
    expect(screen.getByTestId("background-error")).not.toBeNull();
  });
});

describe("BackgroundConfigPanel 就绪呈现与事件直转", () => {
  beforeEach(() => {
    backgroundStore.config = {
      candidate: "stars",
      animationEnabled: false,
      skin: "glass",
    };
  });

  it("候选二选一呈现:当前候选按压态成立、另一候选按压态不成立", () => {
    renderPanel();
    const stars = screen.getByTestId("candidate-stars");
    const aurora = screen.getByTestId("candidate-aurora");
    expect(stars.getAttribute("aria-pressed")).toBe("true");
    expect(aurora.getAttribute("aria-pressed")).toBe("false");
  });

  it("候选卡片内嵌静态预览(动画关,复用 AppBackground 挂接)", () => {
    renderPanel();
    const card = screen.getByTestId("candidate-aurora");
    expect(card.querySelector('[data-animation="off"]')).not.toBeNull();
    expect(within(card).getByTestId("aurora-sky")).not.toBeNull();
  });

  it("当前候选卡片呈现当前背景徽标,另一候选不呈现", () => {
    renderPanel();
    expect(screen.getByTestId("candidate-current-stars")).not.toBeNull();
    expect(screen.queryByTestId("candidate-current-aurora")).toBeNull();
  });

  it("点击候选仅本地选中供预览,不直接开弹窗或转持有层更新", () => {
    renderPanel();
    const aurora = screen.getByTestId("candidate-aurora");

    // 默认选中跟随当前配置(stars),「使用本背景」禁用
    expect(screen.getByTestId("use-background").hasAttribute("disabled")).toBe(
      true,
    );

    fireEvent.click(aurora);
    expect(aurora.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTestId("background-confirm")).toBeNull();
    expect(backgroundStore.updateCandidate).not.toHaveBeenCalled();
    expect(screen.getByTestId("use-background").hasAttribute("disabled")).toBe(
      false,
    );
  });

  it("使用本背景 → 确认弹窗 → 确认后直转持有层更新(携带候选键)", async () => {
    // jsdom location 不可重定义:reload 断言不可桩化,以提交链收口呈现
    // 契约,整页刷新行为由浏览器侧验收
    backgroundStore.updateCandidate.mockResolvedValue(undefined);
    renderPanel();
    fireEvent.click(screen.getByTestId("candidate-aurora"));
    fireEvent.click(screen.getByTestId("use-background"));
    expect(screen.getByTestId("background-confirm")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByTestId("background-confirm")).toBeNull();
    expect(backgroundStore.updateCandidate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("use-background"));
    fireEvent.click(screen.getByTestId("background-confirm"));
    await vi.waitFor(() => {
      expect(backgroundStore.updateCandidate).toHaveBeenCalledWith("aurora");
    });
  });

  it("动画开关点击打开确认弹窗,确认后直转持有层更新 action", async () => {
    backgroundStore.updateAnimationEnabled.mockResolvedValue(undefined);
    renderPanel();
    const switchEl = screen.getByTestId("animation-switch");
    expect(switchEl.getAttribute("data-state")).toBe("unchecked");

    fireEvent.click(switchEl);
    expect(backgroundStore.updateAnimationEnabled).not.toHaveBeenCalled();
    expect(screen.getByTestId("background-confirm")).not.toBeNull();

    fireEvent.click(screen.getByTestId("background-confirm"));
    await vi.waitFor(() => {
      expect(backgroundStore.updateAnimationEnabled).toHaveBeenCalledWith(true);
    });
  });

  it("候选卡片标注有无动画(星点支持/极光无动画)", () => {
    renderPanel();
    expect(screen.getByTestId("candidate-animation-stars").textContent).toBe(
      "支持动画",
    );
    expect(screen.getByTestId("candidate-animation-aurora").textContent).toBe(
      "无动画",
    );
  });

  it("水墨留白候选卡片呈现中文名、无动画徽标与静态预览", () => {
    renderPanel();
    const card = screen.getByTestId("candidate-white-art");
    expect(card.textContent).toContain("水墨留白");
    expect(
      screen.getByTestId("candidate-animation-white-art").textContent,
    ).toBe("无动画");
    expect(card.querySelector('[data-animation="off"]')).not.toBeNull();
    expect(within(card).getByTestId("white-art-sky")).not.toBeNull();
  });

  it("当前候选为水墨留白时动画开关禁用并呈现提示,点击候选可预览", () => {
    backgroundStore.config = {
      candidate: "white-art",
      animationEnabled: false,
      skin: "glass",
    };
    renderPanel();
    expect(
      screen.getByTestId("candidate-white-art").getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByTestId("animation-switch").hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByTestId("animation-unavailable")).not.toBeNull();
  });

  it("当前候选无动画时动画开关禁用并呈现提示", () => {
    backgroundStore.config = {
      candidate: "aurora",
      animationEnabled: false,
      skin: "glass",
    };
    renderPanel();
    const switchEl = screen.getByTestId("animation-switch");
    expect(switchEl.hasAttribute("disabled")).toBe(true);
    expect(screen.getByTestId("animation-unavailable")).not.toBeNull();
  });

  it("保存失败时错误提示就地呈现", () => {
    backgroundStore.error = "SAVE_FAILED";
    renderPanel();
    expect(screen.getByTestId("background-save-error")).not.toBeNull();
  });
});

describe("BackgroundConfigPanel 界面风格选择", () => {
  it("界面风格二选一呈现:当前风格选中态成立、另一风格不成立,当前徽标唯一", () => {
    backgroundStore.config = {
      candidate: "stars",
      animationEnabled: false,
      skin: "glass",
    };
    renderPanel();
    expect(screen.getByTestId("skin-glass").getAttribute("aria-checked")).toBe(
      "true",
    );
    expect(
      screen.getByTestId("skin-minimal-white").getAttribute("aria-checked"),
    ).toBe("false");
    expect(screen.getByTestId("skin-current-glass")).not.toBeNull();
    expect(screen.queryByTestId("skin-current-minimal-white")).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "界面风格" })).not.toBeNull();
  });

  it("当前风格为极简白时选中态与当前徽标落在极简白", () => {
    backgroundStore.config = {
      candidate: "white-art",
      animationEnabled: false,
      skin: "minimal-white",
    };
    renderPanel();
    expect(
      screen.getByTestId("skin-minimal-white").getAttribute("aria-checked"),
    ).toBe("true");
    expect(screen.getByTestId("skin-current-minimal-white")).not.toBeNull();
    expect(screen.queryByTestId("skin-current-glass")).toBeNull();
  });

  it("选择另一界面风格打开确认弹窗(界面风格文案),取消不提交", () => {
    backgroundStore.config = {
      candidate: "stars",
      animationEnabled: false,
      skin: "glass",
    };
    renderPanel();
    fireEvent.click(screen.getByTestId("skin-minimal-white"));

    expect(screen.getByTestId("background-confirm")).not.toBeNull();
    expect(screen.getByText("切换界面风格")).not.toBeNull();
    expect(backgroundStore.updateSkin).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.queryByTestId("background-confirm")).toBeNull();
    expect(backgroundStore.updateSkin).not.toHaveBeenCalled();
  });

  it("点击当前风格不打开确认弹窗、不提交", () => {
    backgroundStore.config = {
      candidate: "stars",
      animationEnabled: false,
      skin: "glass",
    };
    renderPanel();
    fireEvent.click(screen.getByTestId("skin-glass"));
    expect(screen.queryByTestId("background-confirm")).toBeNull();
    expect(backgroundStore.updateSkin).not.toHaveBeenCalled();
  });

  it("界面风格确认后直转持有层 updateSkin(携带风格键)", async () => {
    backgroundStore.config = {
      candidate: "stars",
      animationEnabled: false,
      skin: "glass",
    };
    backgroundStore.updateSkin.mockResolvedValue(undefined);
    renderPanel();

    fireEvent.click(screen.getByTestId("skin-minimal-white"));
    fireEvent.click(screen.getByTestId("background-confirm"));
    await vi.waitFor(() => {
      expect(backgroundStore.updateSkin).toHaveBeenCalledWith("minimal-white");
    });
  });
});

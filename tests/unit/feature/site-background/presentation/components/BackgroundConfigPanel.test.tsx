/**
 * 页面背景管理面板客户端边界测试(store 桩):装载编排调持有层 action、
 * 装载/失败/就绪三态呈现、候选与开关事件直转 action;持有层编排语义归
 * store 测试,呈现细节不在此重复。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
}));

vi.mock("@/feature/site-background/presentation/store", () => ({
  // 选择器感知桩:整态订阅回全对象,选择器订阅回所选字段
  useSiteBackgroundStore: (
    selector?: (state: typeof backgroundStore) => unknown,
  ) => (selector ? selector(backgroundStore) : backgroundStore),
}));

function renderPanel() {
  return render(
    <NextIntlClientProvider messages={adminMessages} locale="zh-CN">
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
    backgroundStore.config = { candidate: "stars", animationEnabled: false };
  });

  it("候选二选一呈现:当前候选按压态成立、另一候选按压态不成立", () => {
    renderPanel();
    const stars = screen.getByTestId("candidate-stars");
    const aurora = screen.getByTestId("candidate-aurora");
    expect(stars.getAttribute("aria-pressed")).toBe("true");
    expect(aurora.getAttribute("aria-pressed")).toBe("false");
  });

  it("点击候选按钮直转持有层更新 action(携带候选键)", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("candidate-aurora"));
    expect(backgroundStore.updateCandidate).toHaveBeenCalledWith("aurora");
  });

  it("动画开关 checked 反映配置值,切换直转持有层更新 action", () => {
    renderPanel();
    const switchEl = screen.getByTestId("animation-switch");
    expect(switchEl.getAttribute("data-state")).toBe("unchecked");
    fireEvent.click(switchEl);
    expect(backgroundStore.updateAnimationEnabled).toHaveBeenCalledWith(true);
  });

  it("保存失败时错误提示就地呈现", () => {
    backgroundStore.error = "SAVE_FAILED";
    renderPanel();
    expect(screen.getByTestId("background-save-error")).not.toBeNull();
  });
});

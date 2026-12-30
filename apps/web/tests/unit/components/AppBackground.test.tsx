/**
 * AppBackground 共享背景承载测试(AXY-48:背景候选统一承载)。
 * 被测面:候选挂接(默认/显式)、两候选共享视觉语言、极光候选零烘焙面;
 * 星点烘焙确定性/失败降级细节归 StarsBackground.test.tsx,不在此重复。
 * 对齐锁定:默认候选字面值 stars(AXY-48 裁决 5),改动即有意变更,须同步本测试。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import AppBackground from "@/feature/site-background/presentation/components/AppBackground";
import { DEFAULT_BACKGROUND_CANDIDATE } from "@/config/background";

// 桩:Canvas 烘焙成功路径(星层渲染依赖客户端烘焙,细节断言归 StarsBackground.test)
function stubCanvasSuccess() {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillStyle: "",
    fillRect: () => {},
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
    "data:image/png;base64,FAKE",
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("AppBackground(tests/unit/components/AppBackground)", () => {
  it("① 无 candidate 入参时按默认候选常量挂接星点候选", () => {
    stubCanvasSuccess();
    const { container } = render(<AppBackground />);

    expect(DEFAULT_BACKGROUND_CANDIDATE).toBe("stars");
    expect(container.querySelector("[data-testid='stars-sky']")).not.toBeNull();
    expect(container.querySelectorAll("[data-star-layer]")).toHaveLength(3);
  });

  it("② candidate=aurora 时挂接极光候选且不渲染星点星层", () => {
    const { container } = render(<AppBackground candidate="aurora" />);

    expect(
      container.querySelector("[data-testid='aurora-sky']"),
    ).not.toBeNull();
    expect(container.querySelectorAll(".stars-layer")).toHaveLength(0);
  });

  it("③ 两候选根容器共享视觉语言:同挂 stars-sky 渐变底且装饰层语义一致", () => {
    stubCanvasSuccess();
    const stars = render(<AppBackground />);
    const starsRoot = stars.container.querySelector(
      "[data-testid='stars-sky']",
    );
    stars.unmount();

    const aurora = render(<AppBackground candidate="aurora" />);
    const auroraRoot = aurora.container.querySelector(
      "[data-testid='aurora-sky']",
    );

    expect(starsRoot?.classList.contains("stars-sky")).toBe(true);
    expect(auroraRoot?.classList.contains("stars-sky")).toBe(true);
    expect(starsRoot?.getAttribute("aria-hidden")).toBe("true");
    expect(auroraRoot?.getAttribute("aria-hidden")).toBe("true");
    expect(starsRoot?.classList.contains("pointer-events-none")).toBe(true);
    expect(auroraRoot?.classList.contains("pointer-events-none")).toBe(true);
  });

  it("②-2 candidate=white-art 时挂接水墨留白候选且不渲染星点星层", () => {
    const { container } = render(<AppBackground candidate="white-art" />);

    expect(
      container.querySelector("[data-testid='white-art-sky']"),
    ).not.toBeNull();
    expect(container.querySelectorAll(".stars-layer")).toHaveLength(0);
    expect(container.querySelector("[data-testid='aurora-sky']")).toBeNull();
  });

  it("③-2 水墨留白候选根容器挂浅色纸底 ink-paper 且装饰层语义一致", () => {
    const { container } = render(<AppBackground candidate="white-art" />);
    const root = container.querySelector("[data-testid='white-art-sky']");

    expect(root?.classList.contains("ink-paper")).toBe(true);
    expect(root?.getAttribute("aria-hidden")).toBe("true");
    expect(root?.classList.contains("pointer-events-none")).toBe(true);
  });

  it("④ 极光候选为纯静态呈现:渲染全程零 Canvas 烘焙调用", () => {
    const bake = vi.spyOn(HTMLCanvasElement.prototype, "getContext");

    render(<AppBackground candidate="aurora" />);

    expect(bake).not.toHaveBeenCalled();
  });

  it("⑤ 水墨留白候选为纯静态呈现:渲染全程零 Canvas 烘焙调用", () => {
    const bake = vi.spyOn(HTMLCanvasElement.prototype, "getContext");

    render(<AppBackground candidate="white-art" />);

    expect(bake).not.toHaveBeenCalled();
  });
});

describe("AppBackground 动画开关承载", () => {
  it("animationEnabled 缺省开:根容器挂 data-animation=on", () => {
    stubCanvasSuccess();
    const { container } = render(<AppBackground />);

    expect(container.querySelector("[data-animation='on']")).not.toBeNull();
  });

  it("animationEnabled=false:根容器挂 data-animation=off 且候选照常挂接", () => {
    const { container } = render(<AppBackground animationEnabled={false} />);

    expect(container.querySelector("[data-animation='off']")).not.toBeNull();
    expect(container.querySelector("[data-testid='stars-sky']")).not.toBeNull();
  });
});

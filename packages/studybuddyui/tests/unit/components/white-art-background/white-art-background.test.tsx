/**
 * WhiteArtBackground 水墨留白候选变体测试(UI-4)。
 * 被测面:装饰结构在场、纸底类、纯静态无动画节点、零 Canvas 烘焙调用。
 */
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

import WhiteArtBackground from "@/components/white-art-background/white-art-background";

describe("WhiteArtBackground(src/components/white-art-background)", () => {
  it("① 渲染水墨留白装饰结构:white-art-sky 根与墨晕笔触装饰层在场", () => {
    const { container } = render(<WhiteArtBackground />);

    expect(
      container.querySelector("[data-testid='white-art-sky']"),
    ).not.toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("② 根容器挂浅色纸底 ink-paper", () => {
    const { container } = render(<WhiteArtBackground />);
    const root = container.querySelector("[data-testid='white-art-sky']");

    expect(root?.classList.contains("ink-paper")).toBe(true);
  });

  it("③ 装饰层对辅助技术隐藏且不拦截指针", () => {
    const { container } = render(<WhiteArtBackground />);
    const root = container.querySelector("[data-testid='white-art-sky']");

    expect(root?.getAttribute("aria-hidden")).toBe("true");
    expect(root?.classList.contains("pointer-events-none")).toBe(true);
    expect(root?.classList.contains("fixed")).toBe(true);
    expect(root?.classList.contains("-z-10")).toBe(true);
  });

  it("④ 水墨留白为纯静态装饰:无动画星层节点且渲染全程零 Canvas 烘焙", () => {
    const bake = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
    const { container } = render(<WhiteArtBackground />);

    expect(container.querySelectorAll(".stars-layer")).toHaveLength(0);
    expect(container.querySelectorAll("[data-star-layer]")).toHaveLength(0);
    expect(bake).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

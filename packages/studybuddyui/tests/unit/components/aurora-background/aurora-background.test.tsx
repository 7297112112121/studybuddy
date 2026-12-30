/**
 * AuroraBackground 极光候选变体测试(AXY-48:自 feature/auth 迁入全局背景体系)。
 * 被测面:装饰结构在场、共享视觉语言根底、纯静态无动画节点;
 * 星点烘焙/循环细节归 StarsBackground.test.tsx。
 */
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import AuroraBackground from "@/components/aurora-background/aurora-background";

describe("AuroraBackground(src/components/aurora-background)", () => {
  it("① 渲染极光装饰结构:aurora-sky 根与 aurora-veil 网格纱在场", () => {
    const { container } = render(<AuroraBackground />);

    expect(
      container.querySelector("[data-testid='aurora-sky']"),
    ).not.toBeNull();
    expect(container.querySelector(".aurora-veil")).not.toBeNull();
  });

  it("② 根容器挂共享渐变底 stars-sky(与星点候选同一视觉语言)", () => {
    const { container } = render(<AuroraBackground />);
    const root = container.querySelector("[data-testid='aurora-sky']");

    expect(root?.classList.contains("stars-sky")).toBe(true);
  });

  it("③ 装饰层对辅助技术隐藏且不拦截指针", () => {
    const { container } = render(<AuroraBackground />);
    const root = container.querySelector("[data-testid='aurora-sky']");

    expect(root?.getAttribute("aria-hidden")).toBe("true");
    expect(root?.classList.contains("pointer-events-none")).toBe(true);
  });

  it("④ 极光为纯静态装饰:渲染结构内无动画星层节点", () => {
    const { container } = render(<AuroraBackground />);

    expect(container.querySelectorAll(".stars-layer")).toHaveLength(0);
    expect(container.querySelectorAll("[data-star-layer]")).toHaveLength(0);
  });
});

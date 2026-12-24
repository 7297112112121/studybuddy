/**
 * 页面背景管理页(/admin/background)骨架测试:页面容器样式与客户端边界
 * 装配;取数与状态接线归 BackgroundConfigPanel 边界测试。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import AdminBackgroundPage from "@/app/(admin)/admin/(protected)/background/page";

vi.mock(
  "@/feature/site-background/presentation/components/BackgroundConfigPanel",
  () => ({
    default: () => <div data-testid="background-panel-stub" />,
  }),
);

afterEach(cleanup);

describe("AdminBackgroundPage 页面骨架", () => {
  it("页面背景管理页呈现全高容器并装配客户端边界", () => {
    const { container } = render(<AdminBackgroundPage />);

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("h-full");
    expect(wrapper.className).toContain("p-4");
    expect(
      wrapper.querySelector("[data-testid='background-panel-stub']"),
    ).not.toBeNull();
  });
});

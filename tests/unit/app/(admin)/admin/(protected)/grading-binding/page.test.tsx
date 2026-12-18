/**
 * 批改业务绑定页(/admin/grading-binding)骨架测试:页面容器样式与客户端
 * 边界装配;取数与状态接线归 GradingBindingSection 边界测试。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import AdminGradingBindingPage from "@/app/(admin)/admin/(protected)/grading-binding/page";

vi.mock(
  "@/feature/agent-publish/presentation/components/GradingBindingSection",
  () => ({
    default: () => <div data-testid="grading-binding-stub" />,
  }),
);

afterEach(cleanup);

describe("AdminGradingBindingPage 页面骨架", () => {
  it("呈现全高卡片容器并装配客户端边界", () => {
    const { container } = render(<AdminGradingBindingPage />);

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("h-full");
    expect(wrapper.className).toContain("p-4");
    const card = wrapper.firstElementChild as HTMLElement;
    expect(card.className).toContain("rounded-xl");
    expect(
      card.querySelector("[data-testid='grading-binding-stub']"),
    ).not.toBeNull();
  });
});

/**
 * 工具管理页(/admin/tools)骨架测试:页面容器样式与客户端边界装配;
 * 取数与状态接线归 AdminToolsClient 边界测试。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import AdminToolsPage from "@/app/(admin)/admin/(protected)/tools/page";

vi.mock("@/feature/admin/presentation/components/AdminToolsClient", () => ({
  default: () => <div data-testid="tools-client-stub" />,
}));

afterEach(cleanup);

describe("AdminToolsPage 页面骨架", () => {
  it("工具管理页呈现全高容器并装配客户端边界", () => {
    const { container } = render(<AdminToolsPage />);

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("h-full");
    expect(wrapper.className).toContain("p-4");
    expect(
      wrapper.querySelector("[data-testid='tools-client-stub']"),
    ).not.toBeNull();
  });
});

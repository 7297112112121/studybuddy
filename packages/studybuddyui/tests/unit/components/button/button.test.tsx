/**
 * Button 基元测试：渲染形态、variant/size 承载、asChild 组合。
 * 被测面：纯视觉承载与组合，业务语义归消费方。
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Button } from "@/components/button/button";

afterEach(() => {
  cleanup();
});

describe("Button(src/components/button)", () => {
  it("① 默认渲染 button 元素并携带 data-slot 与子内容", () => {
    const { getByRole } = render(<Button>保存</Button>);

    const button = getByRole("button");
    expect(button.textContent).toBe("保存");
    expect(button.getAttribute("data-slot")).toBe("button");
    expect(button.getAttribute("data-variant")).toBe("default");
  });

  it("② variant 与 size 以 data 属性与类名承载", () => {
    const { getByRole } = render(
      <Button variant="outline" size="sm">
        边框
      </Button>,
    );

    const button = getByRole("button");
    expect(button.getAttribute("data-variant")).toBe("outline");
    expect(button.getAttribute("data-size")).toBe("sm");
    expect(button.className).toContain("border-border");
  });

  it("③ asChild 时渲染子元素而非 button 元素", () => {
    const { getByText, queryByRole } = render(
      <Button asChild>
        <a href="/next">链接</a>
      </Button>,
    );

    expect(getByText("链接").tagName).toBe("A");
    expect(queryByRole("button")).toBeNull();
  });
});

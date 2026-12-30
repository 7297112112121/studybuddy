/**
 * Label 基元测试：htmlFor 关联与文本渲染。
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Label } from "@/components/label/label";

afterEach(() => {
  cleanup();
});

describe("Label(src/components/label)", () => {
  it("① 渲染 label 元素并携带 htmlFor 与 data-slot", () => {
    const { getByText } = render(<Label htmlFor="account">账户名</Label>);

    const label = getByText("账户名");
    expect(label.tagName).toBe("LABEL");
    expect(label.getAttribute("for")).toBe("account");
    expect(label.getAttribute("data-slot")).toBe("label");
  });
});

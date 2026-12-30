/**
 * Textarea 基元测试：原生属性透传与 data-slot。
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Textarea } from "@/components/textarea/textarea";

afterEach(() => {
  cleanup();
});

describe("Textarea(src/components/textarea)", () => {
  it("① 渲染 textarea 并透传 placeholder 与 data-slot", () => {
    const { getByPlaceholderText } = render(
      <Textarea placeholder="写点什么" />,
    );

    const textarea = getByPlaceholderText("写点什么");
    expect(textarea.tagName).toBe("TEXTAREA");
    expect(textarea.getAttribute("data-slot")).toBe("textarea");
  });
});

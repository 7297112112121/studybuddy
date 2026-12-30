/**
 * Input 基元测试：原生属性透传与 className 合并。
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Input } from "@/components/input/input";

afterEach(() => {
  cleanup();
});

describe("Input(src/components/input)", () => {
  it("① 原生 type 与 placeholder 透传且携带 data-slot", () => {
    const { getByPlaceholderText } = render(
      <Input type="password" placeholder="密码" />,
    );

    const input = getByPlaceholderText("密码");
    expect(input.getAttribute("type")).toBe("password");
    expect(input.getAttribute("data-slot")).toBe("input");
  });

  it("② 传入 className 与基元类合并而非覆盖", () => {
    const { getByPlaceholderText } = render(
      <Input placeholder="合并" className="h-10" />,
    );

    const input = getByPlaceholderText("合并");
    expect(input.className).toContain("h-10");
    expect(input.className).toContain("rounded-lg");
  });
});

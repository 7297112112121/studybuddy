/**
 * Select 基元测试：trigger 渲染与 size 承载。
 * 弹层 portal 与选项交互归 radix，不在此断言。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Select, SelectTrigger, SelectValue } from "@/components/select/select";

afterEach(() => {
  cleanup();
});

describe("Select(src/components/select)", () => {
  it("① trigger 渲染 combobox 并携带 data-slot 与默认 size", () => {
    render(
      <Select>
        <SelectTrigger aria-label="筛选">
          <SelectValue placeholder="选择" />
        </SelectTrigger>
      </Select>,
    );

    const trigger = screen.getByRole("combobox");
    expect(trigger.getAttribute("data-slot")).toBe("select-trigger");
    expect(trigger.getAttribute("data-size")).toBe("default");
    expect(trigger.textContent).toContain("选择");
  });

  it("② size=sm 以 data-size 承载", () => {
    render(
      <Select>
        <SelectTrigger size="sm" aria-label="筛选" />
      </Select>,
    );

    expect(screen.getByRole("combobox").getAttribute("data-size")).toBe("sm");
  });
});

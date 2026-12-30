/**
 * Switch 基元测试：开关态 aria 承载与点击翻转、size 承载。
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Switch } from "@/components/switch/switch";

afterEach(() => {
  cleanup();
});

describe("Switch(src/components/switch)", () => {
  it("① 未选中渲染 role=switch 且 aria-checked=false、携带 data-slot", () => {
    render(<Switch aria-label="开关" />);

    const sw = screen.getByRole("switch");
    expect(sw.getAttribute("aria-checked")).toBe("false");
    expect(sw.getAttribute("data-slot")).toBe("switch");
    expect(sw.getAttribute("data-size")).toBe("default");
  });

  it("② 点击未受控开关翻转 aria-checked", () => {
    render(<Switch aria-label="开关" />);

    const sw = screen.getByRole("switch");
    fireEvent.click(sw);
    expect(sw.getAttribute("aria-checked")).toBe("true");
  });

  it("③ size=sm 以 data-size 承载", () => {
    render(<Switch aria-label="开关" size="sm" />);

    expect(screen.getByRole("switch").getAttribute("data-size")).toBe("sm");
  });
});

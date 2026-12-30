/**
 * Dialog 基元测试：open 态内容渲染、关闭按钮、showCloseButton 开关。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Dialog, DialogContent, DialogTitle } from "@/components/overlay/dialog";

afterEach(() => {
  cleanup();
});

describe("Dialog(src/components/dialog)", () => {
  it("① open 时渲染标题与默认关闭按钮", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>标题</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByText("标题").getAttribute("data-slot")).toBe(
      "dialog-title",
    );
    expect(
      document.querySelector("[data-slot='dialog-close']"),
    ).not.toBeNull();
  });

  it("② showCloseButton=false 时不渲染关闭按钮", () => {
    render(
      <Dialog open>
        <DialogContent showCloseButton={false}>
          <DialogTitle>标题</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    expect(
      document.querySelector("[data-slot='dialog-close']"),
    ).toBeNull();
  });
});

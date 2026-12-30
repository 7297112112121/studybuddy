/**
 * AlertDialog 基元测试：open 态内容渲染（标题/描述/动作）。
 * 悬浮层经 portal 渲染进 document.body，断言用 screen 查询。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/alert-dialog/alert-dialog";

afterEach(() => {
  cleanup();
});

describe("AlertDialog(src/components/alert-dialog)", () => {
  it("① open 时经 portal 渲染标题、描述与动作", () => {
    render(
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>确认删除</AlertDialogTitle>
          <AlertDialogDescription>该操作不可撤销</AlertDialogDescription>
          <AlertDialogAction>继续</AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>,
    );

    expect(screen.getByText("确认删除").getAttribute("data-slot")).toBe(
      "alert-dialog-title",
    );
    expect(screen.getByText("该操作不可撤销")).toBeDefined();
    expect(screen.getByText("继续").getAttribute("data-slot")).toBe(
      "alert-dialog-action",
    );
  });

  it("② 非 open 时不渲染内容", () => {
    render(
      <AlertDialog>
        <AlertDialogContent>
          <AlertDialogTitle>隐藏</AlertDialogTitle>
        </AlertDialogContent>
      </AlertDialog>,
    );

    expect(screen.queryByText("隐藏")).toBeNull();
  });
});

// @vitest-environment jsdom
/**
 * 重命名/移动对话框组件测试(ITEM-7 T-04 组件层,AC-3):预填、doc/package
 * 字段分型、留空不变折叠、提交载荷携版本戳、错误不关窗。
 * mock 边界:纯展示+回调注入,无 store/fetch 桩。
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  RenameEntryDialog,
  type RenameSubmitInput,
} from "@/feature/content/presentation/components/RenameEntryDialog";
import type { EntryView } from "@/feature/content/validation";

const DOC_VIEW: EntryView = {
  id: "e1",
  dir: "docs/adr",
  name: "ADR-0055",
  type: "doc",
  status: "active",
  version: 3,
  fileCount: 1,
  fileName: "adr-0055.md",
  updatedAt: "2026-12-26T00:00:00.000Z",
};

const PACKAGE_VIEW: EntryView = {
  id: "e2",
  dir: ".agents/skills",
  name: "demo-pkg",
  type: "package",
  status: "active",
  version: 5,
  fileCount: 2,
  updatedAt: "2026-12-26T00:00:00.000Z",
};

function renderDialog(
  entry: EntryView,
  onSubmit: (input: RenameSubmitInput) => Promise<void>,
): void {
  render(
    <RenameEntryDialog entry={entry} onClose={vi.fn()} onSubmit={onSubmit} />,
  );
}

describe("重命名/移动对话框", () => {
  afterEach(() => {
    cleanup();
  });

  it("S-R1 doc 预填目录与真实文件名,改文件名提交携版本戳", async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderDialog(DOC_VIEW, onSubmit);
    expect((screen.getByLabelText(/目录路径/) as HTMLInputElement).value).toBe(
      "docs/adr",
    );
    expect((screen.getByLabelText(/文件名/) as HTMLInputElement).value).toBe(
      "adr-0055.md",
    );
    fireEvent.change(screen.getByLabelText(/文件名/), {
      target: { value: "adr-0055-决策.md" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交" }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        dir: undefined,
        fileName: "adr-0055-决策.md",
        version: 3,
      }),
    );
  });

  it("S-R2 package 提交携 name(整体改名),版本戳为条目版本", async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderDialog(PACKAGE_VIEW, onSubmit);
    fireEvent.change(screen.getByLabelText(/条目名/), {
      target: { value: "demo-pkg-2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交" }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        dir: undefined,
        name: "demo-pkg-2",
        version: 5,
      }),
    );
  });

  it("S-R3 全留空=无目标字段仍提交(契约层 400 兜底),失败不关窗", async () => {
    const onSubmit = vi.fn(async () => {
      throw new Error("INVALID_INPUT");
    });
    const onClose = vi.fn();
    render(
      <RenameEntryDialog
        entry={DOC_VIEW}
        onClose={onClose}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "提交" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onClose).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "提交" }).hasAttribute("disabled"),
    ).toBe(false);
  });

  it("S-R4 entry 为 null 不渲染", () => {
    render(
      <RenameEntryDialog
        entry={null}
        onClose={vi.fn()}
        onSubmit={vi.fn(async () => undefined)}
      />,
    );
    expect(screen.queryByRole("button", { name: "提交" })).toBeNull();
  });
});

// @vitest-environment jsdom
/**
 * 内容文件树组件测试(ITEM-5 S-1/S-2 组件层,AC-3/4):条目名渲染、
 * 展开触发详情惰性加载、点击文件回传选中。
 * mock 边界:组件为纯展示,数据经 Props 注入,无 store/fetch 桩。
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ContentTreeClient,
  type SelectedFile,
} from "@/feature/content/presentation/components/ContentTreeClient";
import type { EntryFileView, EntryView } from "@/feature/content/validation";

const ENTRY_VIEW: EntryView = {
  id: "e1",
  dir: "docs/adr",
  name: "ADR-0055",
  type: "doc",
  status: "active",
  version: 1,
  fileCount: 1,
  updatedAt: "2026-12-24T00:00:00.000Z",
};

const FILES: EntryFileView[] = [
  {
    id: "f1",
    path: "content.md",
    content: "正文甲",
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
];

function renderTree(overrides?: {
  filesByEntry?: Record<string, EntryFileView[]>;
  onSelectFile?: (file: SelectedFile) => void;
}) {
  return render(
    <ContentTreeClient
      entries={[ENTRY_VIEW]}
      filesByEntry={overrides?.filesByEntry ?? {}}
      selectedFile={null}
      loadEntryDetail={vi.fn()}
      onSelectFile={overrides?.onSelectFile ?? vi.fn()}
      onDeleteEntry={vi.fn()}
    />,
  );
}

describe("内容文件树", () => {
  afterEach(() => {
    cleanup();
  });

  it("S-1 渲染目录段与条目名", () => {
    renderTree();
    expect(screen.getByText("docs")).toBeTruthy();
    expect(screen.getByText("adr")).toBeTruthy();
    expect(screen.getByText("ADR-0055")).toBeTruthy();
  });

  it("S-2 点击条目触发详情惰性加载", () => {
    const loadEntryDetail = vi.fn();
    render(
      <ContentTreeClient
        entries={[ENTRY_VIEW]}
        filesByEntry={{}}
        selectedFile={null}
        loadEntryDetail={loadEntryDetail}
        onSelectFile={vi.fn()}
        onDeleteEntry={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText("ADR-0055"));
    expect(loadEntryDetail).toHaveBeenCalledWith("e1");
  });

  it("S-2b 缓存已有文件列表时渲染文件叶,点击回传选中", () => {
    const onSelectFile = vi.fn();
    renderTree({ filesByEntry: { e1: FILES }, onSelectFile });
    fireEvent.click(screen.getByText("content.md"));
    expect(onSelectFile).toHaveBeenCalledWith({
      entryId: "e1",
      path: "content.md",
    });
  });
});

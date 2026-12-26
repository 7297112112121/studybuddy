// @vitest-environment jsdom
/**
 * 内容文件树组件测试(ITEM-5 S-1/S-2 组件层,AC-3/4;ITEM-7 AC-1/AC-4 分型):
 * doc=真实文件名叶节点(无伪目录壳,点击直开编辑),package=目录+文件叶;
 * 展开触发详情惰性加载、点击文件回传选中、改名/移动入口回传。
 * mock 边界:组件为纯展示,数据经 Props 注入,无 store/fetch 桩。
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
  ContentTreeClient,
  type SelectedFile,
} from "@/feature/content/presentation/components/ContentTreeClient";
import {
  composeFileName,
  FILE_SUFFIX_OPTIONS,
  selectedPathAfterRename,
} from "@/feature/content/presentation/tree";
import type { EntryFileView, EntryView } from "@/feature/content/validation";

const DOC_VIEW: EntryView = {
  id: "e1",
  dir: "docs/adr",
  name: "ADR-0055",
  type: "doc",
  status: "active",
  version: 1,
  fileCount: 1,
  fileName: "adr-0055-决策.md",
  updatedAt: "2026-12-24T00:00:00.000Z",
};

const PACKAGE_VIEW: EntryView = {
  id: "e2",
  dir: "docs/adr",
  name: "skill 包",
  type: "package",
  status: "active",
  version: 1,
  fileCount: 1,
  updatedAt: "2026-12-24T00:00:00.000Z",
};

const PACKAGE_FILES: EntryFileView[] = [
  {
    id: "f2",
    path: "SKILL.md",
    content: "正文乙",
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
];

function renderTree(overrides?: {
  entries?: EntryView[];
  filesByEntry?: Record<string, EntryFileView[]>;
  onSelectFile?: (file: SelectedFile) => void;
  onRenameEntry?: (entryId: string) => void;
}) {
  return render(
    <ContentTreeClient
      entries={overrides?.entries ?? [DOC_VIEW]}
      filesByEntry={overrides?.filesByEntry ?? {}}
      selectedFile={null}
      loadEntryDetail={vi.fn()}
      onSelectFile={overrides?.onSelectFile ?? vi.fn()}
      onDeleteEntry={vi.fn()}
      onRenameEntry={overrides?.onRenameEntry ?? vi.fn()}
    />,
  );
}

describe("内容文件树", () => {
  afterEach(() => {
    cleanup();
  });

  it("S-1 渲染目录段与 doc 真实文件名叶(AC-1,无伪目录与条目名壳)", () => {
    renderTree();
    expect(screen.getByText("docs")).toBeTruthy();
    expect(screen.getByText("adr")).toBeTruthy();
    expect(screen.getByText("adr-0055-决策.md")).toBeTruthy();
    // 伪目录壳与条目名节点不再出现
    expect(screen.queryByText("ADR-0055")).toBeNull();
    expect(screen.queryByText("content.md")).toBeNull();
  });

  it("S-1b doc 文件名与条目名解耦:缺 fileName 时回退条目名显示(AC-4)", () => {
    renderTree({ entries: [{ ...DOC_VIEW, fileName: undefined }] });
    expect(screen.getByText("ADR-0055")).toBeTruthy();
  });

  it("S-2 点击 doc 文件叶直开编辑并装载详情(F-2 修复;断言随回流 T-R2 批准翻转)", async () => {
    const loadEntryDetail = vi.fn();
    const onSelectFile = vi.fn();
    render(
      <ContentTreeClient
        entries={[DOC_VIEW]}
        filesByEntry={{}}
        selectedFile={null}
        loadEntryDetail={loadEntryDetail}
        onSelectFile={onSelectFile}
        onDeleteEntry={vi.fn()}
        onRenameEntry={vi.fn()}
      />,
    );
    // 选中在装载完成的微任务后回传,异步等待
    fireEvent.click(screen.getByText("adr-0055-决策.md"));
    await waitFor(() =>
      expect(onSelectFile).toHaveBeenCalledWith({
        entryId: "e1",
        path: "adr-0055-决策.md",
      }),
    );
    // F-2:选中即须惰性装载正文,否则编辑窗对既有条目恒空白
    expect(loadEntryDetail).toHaveBeenCalledWith("e1");
  });

  it("S-2b package 维持目录展开(缓存命中自动展开),文件叶点击回传选中", () => {
    const onSelectFile = vi.fn();
    renderTree({
      entries: [PACKAGE_VIEW],
      filesByEntry: { e2: PACKAGE_FILES },
      onSelectFile,
    });
    fireEvent.click(screen.getByText("SKILL.md"));
    expect(onSelectFile).toHaveBeenCalledWith({
      entryId: "e2",
      path: "SKILL.md",
    });
  });

  it("S-3 改名/移动入口回传条目 ID(AC-3 入口)", () => {
    const onRenameEntry = vi.fn();
    renderTree({ onRenameEntry });
    fireEvent.click(screen.getByText("改名/移动"));
    expect(onRenameEntry).toHaveBeenCalledWith("e1");
  });

  it("S-T2 改名后选中路径跟随:doc 换新真名,package 保持包内路径(F-3,红靶)", () => {
    // doc:文件名变更后选中路径须切到新真实文件名(条目名不参与)
    expect(
      selectedPathAfterRename({ ...DOC_VIEW, fileName: "changelog-v2.md" }),
    ).toBe("changelog-v2.md");
    // doc 缺 fileName 回退条目名
    expect(selectedPathAfterRename({ ...DOC_VIEW, fileName: undefined })).toBe(
      "ADR-0055",
    );
    // package:整体改名/移动不动包内相对路径
    expect(selectedPathAfterRename(PACKAGE_VIEW, "SKILL.md")).toBe("SKILL.md");
  });

  it("S-T3 新建文件名合成=文件名称+尾缀下拉值(T-R5,红靶)", () => {
    expect(composeFileName("release-notes", ".md")).toBe("release-notes.md");
    expect(composeFileName("probe", ".json")).toBe("probe.json");
    expect(composeFileName("doc", ".mdx")).toBe("doc.mdx");
    expect(FILE_SUFFIX_OPTIONS).toEqual([".md", ".json", ".mdx"]);
  });
});

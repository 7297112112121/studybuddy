// @vitest-environment jsdom
/**
 * 内嵌编辑窗口组件测试(ITEM-5 S-3/S-4,AC-5/6,D-03):保存携
 * path+content+version(BR-01)、成功回调 onSaved、409 冲突覆盖/放弃双臂。
 * mock 边界:组件之相邻依赖是请求层(vi.mock requests,单测纪律)。
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const saveMock = vi.hoisted(() => vi.fn());
const detailMock = vi.hoisted(() => vi.fn());

vi.mock("@/feature/content/requests", () => ({
  requestEntrySave: saveMock,
  requestEntryDetail: detailMock,
}));

import { EntryEditorPanel } from "@/feature/content/presentation/components/EntryEditorPanel";

const LATEST_DETAIL = {
  entry: {
    id: "e1",
    dir: "docs/adr",
    name: "ADR-0055",
    type: "doc",
    status: "active",
    version: 3,
    fileCount: 1,
    updatedAt: "2026-12-25T00:00:00.000Z",
  },
  files: [
    {
      id: "f1",
      path: "content.md",
      content: "最新文",
      updatedAt: "2026-12-25T00:00:00.000Z",
    },
  ],
};

function detailResponse(): unknown {
  return LATEST_DETAIL;
}

function renderPanel(onSaved?: () => void) {
  return render(
    <EntryEditorPanel
      entryId="e1"
      path="content.md"
      initialContent="正文甲"
      initialVersion={1}
      onSaved={onSaved}
    />,
  );
}

describe("内嵌编辑窗口", () => {
  afterEach(() => {
    cleanup();
    saveMock.mockReset();
    detailMock.mockReset();
  });

  it("S-3 保存成功:PUT 携 path+content+version,呈现已保存并回调 onSaved", async () => {
    const onSaved = vi.fn();
    saveMock.mockResolvedValue({ ...LATEST_DETAIL.entry, version: 2 });
    renderPanel(onSaved);
    const editor = (await screen.findByRole("textbox")) as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: "正文乙" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    expect(saveMock.mock.calls[0]).toEqual([
      "e1",
      { path: "content.md", content: "正文乙", version: 1 },
    ]);
    expect(await screen.findByText("已保存")).toBeTruthy();
    expect(onSaved).toHaveBeenCalled();
  });

  it("S-4 409 冲突:呈现更新提示与覆盖/放弃(AC-6)", async () => {
    saveMock.mockRejectedValue(new Error("CONCURRENT_CONFLICT"));
    renderPanel();
    await screen.findByRole("textbox");
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(await screen.findByText("内容已被他人更新")).toBeTruthy();
    expect(screen.getByRole("button", { name: "覆盖" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "放弃" })).toBeTruthy();
  });

  it("S-4b 覆盖臂:以最新版本号为底重写保存", async () => {
    saveMock
      .mockRejectedValueOnce(new Error("CONCURRENT_CONFLICT"))
      .mockResolvedValue({ ...LATEST_DETAIL.entry, version: 4 });
    detailMock.mockResolvedValue(detailResponse());
    renderPanel();
    await screen.findByRole("textbox");
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await screen.findByText("内容已被他人更新");
    fireEvent.click(screen.getByRole("button", { name: "覆盖" }));
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2));
    expect(saveMock.mock.calls[1]).toEqual([
      "e1",
      { path: "content.md", content: "正文甲", version: 3 },
    ]);
    expect(await screen.findByText("已保存")).toBeTruthy();
  });

  it("S-4c 放弃臂:重载最新内容并清除冲突", async () => {
    saveMock.mockRejectedValue(new Error("CONCURRENT_CONFLICT"));
    detailMock.mockResolvedValue(detailResponse());
    renderPanel();
    await screen.findByRole("textbox");
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await screen.findByText("内容已被他人更新");
    fireEvent.click(screen.getByRole("button", { name: "放弃" }));
    const editor = (await screen.findByRole("textbox")) as HTMLTextAreaElement;
    await waitFor(() => expect(editor.value).toBe("最新文"));
    expect(screen.queryByText("内容已被他人更新")).toBeNull();
  });
});

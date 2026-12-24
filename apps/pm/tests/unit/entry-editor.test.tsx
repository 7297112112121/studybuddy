// @vitest-environment jsdom
/**
 * 编辑页组件测试(W4):详情装载与保存编排(BR-01 冲突提示覆盖/放弃)。
 * mock 边界:组件之相邻依赖是 fetch(vi.stubGlobal)。
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fetchStub = vi.hoisted(() => vi.fn());

vi.stubGlobal("fetch", fetchStub);

import { EntryEditorClient } from "@/feature/content/presentation/components/EntryEditorClient";

const DETAIL = {
  entry: {
    id: "e1",
    dir: "docs/adr",
    name: "ADR-0055",
    type: "doc",
    status: "active",
    version: 1,
    fileCount: 1,
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
  files: [
    {
      id: "f1",
      path: "content.md",
      content: "正文甲",
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
  ],
};

function detailResponse(): Response {
  return new Response(JSON.stringify({ ok: true, data: DETAIL }), {
    headers: { "content-type": "application/json" },
  });
}

describe("编辑页", () => {
  afterEach(() => {
    cleanup();
    fetchStub.mockReset();
  });

  it("S-13 装载详情后 textarea 承载正文", async () => {
    fetchStub.mockResolvedValue(detailResponse());
    render(<EntryEditorClient entryId="e1" />);
    const editor = (await screen.findByRole("textbox")) as HTMLTextAreaElement;
    expect(editor.value).toBe("正文甲");
  });

  it("S-14 保存成功:PUT 携版本戳并呈现已保存", async () => {
    fetchStub
      .mockResolvedValueOnce(detailResponse())
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: true, data: { ...DETAIL.entry, version: 2 } }),
          { headers: { "content-type": "application/json" } },
        ),
      );
    render(<EntryEditorClient entryId="e1" />);
    await screen.findByRole("textbox");
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(screen.getByText("已保存")).toBeTruthy());
    const [url, init] = fetchStub.mock.calls[1];
    expect(url).toBe("/api/entries/e1");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toMatchObject({ version: 1 });
  });

  it("S-15 并发冲突:呈现更新提示与覆盖/放弃(AC-6)", async () => {
    fetchStub
      .mockResolvedValueOnce(detailResponse())
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: false, error: "CONCURRENT_CONFLICT" }),
          { headers: { "content-type": "application/json" } },
        ),
      );
    render(<EntryEditorClient entryId="e1" />);
    await screen.findByRole("textbox");
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(await screen.findByText("内容已被他人更新")).toBeTruthy();
    expect(screen.getByRole("button", { name: "覆盖" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "放弃" })).toBeTruthy();
  });
});

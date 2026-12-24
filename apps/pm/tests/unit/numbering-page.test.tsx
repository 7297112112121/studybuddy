// @vitest-environment jsdom
/**
 * 编号管理页组件测试:取号呈现、新增类型、基线录入、删除确认。
 * mock 边界:组件之相邻依赖是 store(组件测试 mock store,单测纪律)
 * 与 fetch(写编排)。
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fetchStub = vi.hoisted(() => vi.fn());
const storeState = vi.hoisted(() => ({
  types: [
    {
      id: "t-user",
      typeKey: "USER",
      isBuiltin: true,
      baselineMax: 0,
      status: "active",
      issuedCount: 0,
      createdAt: "2026-12-24T00:00:00.000Z",
    },
    {
      id: "t-item",
      typeKey: "ITEM",
      isBuiltin: true,
      baselineMax: 0,
      status: "active",
      issuedCount: 0,
      createdAt: "2026-12-24T00:00:00.000Z",
    },
  ],
  issued: [],
  selectedTypeId: null,
  loading: false,
  errorMessage: null,
  loadTypes: vi.fn(async () => {}),
  selectType: vi.fn(async () => {}),
  clearError: vi.fn(),
}));

vi.stubGlobal("fetch", fetchStub);

vi.mock("@/feature/numbering/presentation/store", () => ({
  useNumberingStore: Object.assign(
    vi.fn((selector: (state: typeof storeState) => unknown) =>
      selector(storeState),
    ),
    { getState: () => storeState },
  ),
}));

import { NumberingPageClient } from "@/feature/numbering/presentation/components/NumberingPageClient";

function okResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
}

describe("编号管理页", () => {
  afterEach(() => {
    cleanup();
    fetchStub.mockReset();
    storeState.loadTypes.mockClear();
    storeState.selectType.mockClear();
  });

  it("N-13 取号:POST issue 端点并呈现已取新编号", async () => {
    fetchStub.mockResolvedValue(
      okResponse({
        ok: true,
        data: {
          id: "i9",
          typeId: "t-user",
          number: 3,
          issuedAt: "2026-12-24T00:00:00.000Z",
        },
      }),
    );
    render(<NumberingPageClient />);
    expect(screen.getByText("USER")).toBeTruthy();
    expect(screen.getByText("ITEM")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "取号" })[0]);
    await waitFor(() => expect(fetchStub).toHaveBeenCalled());
    expect(fetchStub.mock.calls[0][0]).toBe(
      "/api/numbering/types/t-user/issue",
    );
    expect(await screen.findByText(/已取号 USER-3/)).toBeTruthy();
  });

  it("N-14 新增自定义类型:POST types 端点携带合法前缀", async () => {
    fetchStub.mockResolvedValue(
      okResponse({
        ok: true,
        data: {
          id: "t9",
          typeKey: "WTK",
          isBuiltin: false,
          baselineMax: 0,
          status: "active",
          issuedCount: 0,
          createdAt: "2026-12-24T00:00:00.000Z",
        },
      }),
    );
    render(<NumberingPageClient />);
    fireEvent.click(screen.getByRole("button", { name: "新增类型" }));
    fireEvent.change(screen.getByLabelText("前缀(大写字母 2-10)"), {
      target: { value: "WTK" },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建" }));
    await waitFor(() => expect(fetchStub).toHaveBeenCalled());
    expect(fetchStub.mock.calls[0][0]).toBe("/api/numbering/types");
    expect(JSON.parse(fetchStub.mock.calls[0][1].body)).toEqual({
      typeKey: "WTK",
    });
  });

  it("N-06c 基线录入:PUT types/[id] 携带基线数值", async () => {
    fetchStub.mockResolvedValue(
      okResponse({ ok: true, data: { baselineMax: 42 } }),
    );
    render(<NumberingPageClient />);
    const inputs = screen.getAllByLabelText("基线数值");
    fireEvent.change(inputs[0], { target: { value: "42" } });
    fireEvent.click(screen.getAllByRole("button", { name: "保存基线" })[0]);
    await waitFor(() => expect(fetchStub).toHaveBeenCalled());
    expect(fetchStub.mock.calls[0][0]).toBe("/api/numbering/types/t-user");
    expect(JSON.parse(fetchStub.mock.calls[0][1].body)).toEqual({
      baselineMax: 42,
    });
  });

  it("N-05c 删除:确认弹窗后 DELETE 软删端点", async () => {
    fetchStub.mockResolvedValue(okResponse({ ok: true }));
    render(<NumberingPageClient />);
    fireEvent.click(screen.getAllByRole("button", { name: "删除" })[0]);
    // UI-5 改版:确认弹窗为 AlertDialog,弹窗内确认按钮同名「删除」,取弹窗内那颗
    const confirmButton = await screen
      .findByRole("alertdialog")
      .then((dialog) => within(dialog).getByRole("button", { name: "删除" }));
    fireEvent.click(confirmButton);
    await waitFor(() => expect(fetchStub).toHaveBeenCalled());
    expect(fetchStub.mock.calls[0][0]).toBe("/api/numbering/types/t-user");
    expect(fetchStub.mock.calls[0][1].method).toBe("DELETE");
  });
});

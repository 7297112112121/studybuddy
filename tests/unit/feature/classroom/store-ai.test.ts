/**
 * 课堂代码 store AI 写链路编排测试(AXY-39):整域失效入口(D-12)、created
 * 自动打开+指针写(BR-11)、deleted 回落第一份(U-2-2a)、dirty 保护不覆盖
 * 编辑器(U-2-3a)与对话轮 flush 钩子(BR-10,U-2-1a)。store 测试桩 fetch
 * (单元测试纪律分层 mock 边界);断言预留,预期红,等待编排实现。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createClassroomCodeMock,
  fetchClassroomCodeMock,
  fetchClassroomCodesMock,
  openRunStreamMock,
  postRunInputMock,
  postRunTerminateMock,
  putClassroomCodeMock,
  putLastOpenedCodeMock,
  renameClassroomCodeMock,
  deleteClassroomCodeMock,
  startInteractiveRunMock,
} = vi.hoisted(() => ({
  createClassroomCodeMock: vi.fn(),
  fetchClassroomCodeMock: vi.fn(),
  fetchClassroomCodesMock: vi.fn(),
  openRunStreamMock: vi.fn(),
  postRunInputMock: vi.fn(),
  postRunTerminateMock: vi.fn(),
  putClassroomCodeMock: vi.fn(),
  putLastOpenedCodeMock: vi.fn(),
  renameClassroomCodeMock: vi.fn(),
  deleteClassroomCodeMock: vi.fn(),
  startInteractiveRunMock: vi.fn(),
}));

vi.mock("@/feature/classroom/requests", () => ({
  createClassroomCode: createClassroomCodeMock,
  fetchClassroomCode: fetchClassroomCodeMock,
  fetchClassroomCodes: fetchClassroomCodesMock,
  openRunStream: openRunStreamMock,
  postRunInput: postRunInputMock,
  postRunTerminate: postRunTerminateMock,
  putClassroomCode: putClassroomCodeMock,
  putLastOpenedCode: putLastOpenedCodeMock,
  renameClassroomCode: renameClassroomCodeMock,
  deleteClassroomCode: deleteClassroomCodeMock,
  startInteractiveRun: startInteractiveRunMock,
}));

import { useClassroomStore } from "@/feature/classroom/presentation/store";
import type {
  ClassroomCodeListItem,
  ClassroomCodeView,
} from "@/feature/classroom/validation";

function listItem(
  id: string,
  name: string,
  language: ClassroomCodeListItem["language"] = "python",
): ClassroomCodeListItem {
  return { id, name, language, updatedAt: "2026-12-16T00:00:00.000Z" };
}

function codeView(
  id: string,
  content: string | null,
  language: ClassroomCodeView["language"] = "python",
): ClassroomCodeView {
  return {
    id,
    name: `代码-${id}`,
    content,
    language,
    updatedAt: "2026-12-16T00:00:00.000Z",
  };
}

function seedSelected(
  codes: ClassroomCodeListItem[],
  selectedId: string | null,
  content: string,
  overrides: { dirty?: boolean; saving?: boolean } = {},
): void {
  useClassroomStore.setState({
    loaded: true,
    loadError: false,
    codes,
    selectedId,
    content,
    language: "python",
    dirty: overrides.dirty ?? false,
    saving: overrides.saving ?? false,
    lastError: null,
    runResult: null,
    runError: false,
    runNotice: null,
    interactiveSessionId: null,
    interactiveStatus: "idle",
    transcript: [],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchClassroomCodesMock.mockResolvedValue({
    ok: true,
    data: { items: [], lastOpenedCodeId: null },
  });
  fetchClassroomCodeMock.mockResolvedValue({
    ok: true,
    data: codeView("a", ""),
  });
  putClassroomCodeMock.mockResolvedValue({ ok: true });
  putLastOpenedCodeMock.mockResolvedValue({ ok: true });
});

describe("classroom store 整域失效入口(D-12)", () => {
  it("invalidateAll 重取列表与选中份内容,选中份保持", async () => {
    seedSelected([listItem("a", "甲")], "a", "旧内容");
    fetchClassroomCodesMock.mockResolvedValue({
      ok: true,
      data: {
        items: [listItem("a", "甲"), listItem("b", "乙")],
        lastOpenedCodeId: "a",
      },
    });
    fetchClassroomCodeMock.mockResolvedValue({
      ok: true,
      data: codeView("a", "甲的新内容"),
    });

    await useClassroomStore.getState().invalidateAll();

    const state = useClassroomStore.getState();
    expect(state.codes).toHaveLength(2);
    expect(state.content).toBe("甲的新内容");
    expect(state.selectedId).toBe("a");
    expect(state.loaded).toBe(true);
  });
});

describe("classroom store AI 事件编排", () => {
  it("created 事件 → 重取列表并自动打开新份 + 写上次打开指针(BR-11)", async () => {
    seedSelected([listItem("a", "甲")], "a", "甲内容");
    fetchClassroomCodesMock.mockResolvedValue({
      ok: true,
      data: {
        items: [listItem("a", "甲"), listItem("b", "新建份")],
        lastOpenedCodeId: "a",
      },
    });
    fetchClassroomCodeMock.mockImplementation(async (id: string) => ({
      ok: true,
      data: codeView(id, id === "b" ? "" : "甲内容"),
    }));

    await useClassroomStore
      .getState()
      .onClassroomChanged({ action: "created", codeId: "b" });

    const state = useClassroomStore.getState();
    expect(state.selectedId).toBe("b");
    expect(state.content).toBe("");
    expect(putLastOpenedCodeMock).toHaveBeenCalledWith({ codeId: "b" });
  });

  it("deleted 事件且选中份被删 → 回落列表第一份(U-2-2a)", async () => {
    seedSelected(
      [listItem("a", "甲"), listItem("b", "乙")],
      "b",
      "乙内容",
    );
    fetchClassroomCodesMock.mockResolvedValue({
      ok: true,
      data: {
        items: [listItem("a", "甲")],
        lastOpenedCodeId: "b",
      },
    });
    fetchClassroomCodeMock.mockImplementation(async (id: string) => ({
      ok: true,
      data: codeView(id, "甲内容"),
    }));

    await useClassroomStore
      .getState()
      .onClassroomChanged({ action: "deleted", codeId: "b" });

    const state = useClassroomStore.getState();
    expect(state.selectedId).toBe("a");
    expect(state.content).toBe("甲内容");
    expect(state.codes).toHaveLength(1);
  });

  it("updated 事件且不脏 → 选中份内容刷新为 AI 版(即时呈现,AC-2)", async () => {
    seedSelected([listItem("a", "甲")], "a", "旧内容");
    fetchClassroomCodesMock.mockResolvedValue({
      ok: true,
      data: { items: [listItem("a", "甲")], lastOpenedCodeId: "a" },
    });
    fetchClassroomCodeMock.mockResolvedValue({
      ok: true,
      data: codeView("a", "AI 改写版"),
    });

    await useClassroomStore
      .getState()
      .onClassroomChanged({ action: "updated", codeId: "a" });

    expect(useClassroomStore.getState().content).toBe("AI 改写版");
  });

  it("updated 事件且 dirty(flush 失败残留)→ 不覆盖编辑器内容,但列表仍刷新(U-2-3a)", async () => {
    seedSelected([listItem("a", "甲")], "a", "用户未保存修改", {
      dirty: true,
    });
    fetchClassroomCodesMock.mockResolvedValue({
      ok: true,
      data: {
        items: [listItem("a", "甲-重命名后")],
        lastOpenedCodeId: "a",
      },
    });

    await useClassroomStore
      .getState()
      .onClassroomChanged({ action: "updated", codeId: "a" });

    const state = useClassroomStore.getState();
    expect(state.content).toBe("用户未保存修改");
    expect(state.dirty).toBe(true);
    expect(fetchClassroomCodeMock).not.toHaveBeenCalled();
    expect(state.codes[0]?.name).toBe("甲-重命名后");
  });
});

describe("classroom store 对话轮 flush 钩子(BR-10,U-2-1a)", () => {
  it("dirty → 按选中份快照静默保存,不抛出", async () => {
    seedSelected([listItem("a", "甲")], "a", "未保存内容", { dirty: true });

    await expect(
      useClassroomStore.getState().flushForAiRound(),
    ).resolves.toBeUndefined();
    expect(putClassroomCodeMock).toHaveBeenCalledWith("a", {
      content: "未保存内容",
      language: "python",
    });
  });

  it("不 dirty → 不发起保存", async () => {
    seedSelected([listItem("a", "甲")], "a", "已保存内容");

    await useClassroomStore.getState().flushForAiRound();

    expect(putClassroomCodeMock).not.toHaveBeenCalled();
  });

  it("保存失败不阻塞对话轮(best-effort,TR-04 缓解)", async () => {
    seedSelected([listItem("a", "甲")], "a", "未保存内容", { dirty: true });
    putClassroomCodeMock.mockResolvedValue({
      ok: false,
      error: "SERVER_ERROR",
    });

    await expect(
      useClassroomStore.getState().flushForAiRound(),
    ).resolves.toBeUndefined();
    expect(useClassroomStore.getState().dirty).toBe(true);
  });
});

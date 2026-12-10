/**
 * position store 编排测试:fetch 全桩(vi.stubGlobal),断言清单装载与
 * 竞态、选中/占位草稿还原、保存创建/更新分派与提交门拦截、删除编排
 * (硬删不追溯已创建用户级角色);面板呈现归组件测试轨。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ApiResult } from "@/config/error";
import { usePositionStore } from "@/feature/position/presentation/store";

function contractBody(payload: ApiResult<unknown> | { ok: true }): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** 按 URL+方法桩契约端点:清单读与创建/更新/删除写各自落键;删除等
 *  无载荷写端点成功臂无 data,类型放宽为裸 ok 形态。 */
function stubContractFetch(
  byKey: Record<string, ApiResult<unknown> | { ok: true }> = {},
  responder?: (
    url: string,
    init: RequestInit | undefined,
  ) => ApiResult<unknown> | { ok: true },
) {
  const fetchMock = vi.fn(
    async (
      url: string | URL | Request,
      init?: RequestInit,
    ): Promise<Response> => {
      const href = typeof url === "string" ? url : url.toString();
      const method = init?.method ?? "GET";
      const key = `${method} ${href}`;
      const payload = responder?.(href, init) ??
        byKey[key] ??
        byKey[href] ?? { ok: true };
      return contractBody(payload);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  usePositionStore.setState(usePositionStore.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("store 初始状态", () => {
  it("初始状态各失败与进行中标记干净、清单为空、选中为空", () => {
    const state = usePositionStore.getInitialState();
    expect(state.positions).toEqual([]);
    expect(state.positionsLoadError).toBe(false);
    expect(state.selectedPositionId).toBeNull();
    expect(state.positionDraft).toBeNull();
    expect(state.positionSaveError).toBe(false);
    expect(state.positionDeleting).toBe(false);
    expect(state.positionDeleteError).toBe(false);
    expect(state.positionFieldErrors).toEqual([]);
  });
});

describe("职位域编排(AXY-26 骨架红靶,实现轨落地后转绿)", () => {
  const POSITION_VIEW = {
    id: "pos-1",
    name: "示例职位甲",
    basePrompt: "提示词原文",
    createdAt: "2026-12-01T10:00:00",
    updatedAt: "2026-12-01T10:00:00",
  };

  it("loadPositions 清单写入并清装载失败标记", async () => {
    stubContractFetch({
      "/api/admin/positions": { ok: true, data: [POSITION_VIEW] },
    });

    const result = await usePositionStore.getState().loadPositions();

    expect(result?.ok).toBe(true);
    expect(usePositionStore.getState().positions).toEqual([POSITION_VIEW]);
    expect(usePositionStore.getState().positionsLoadError).toBe(false);
  });

  it("createPosition 占位置顶置选中,空草稿预填占位名", () => {
    usePositionStore.getState().createPosition("新建职位");

    const state = usePositionStore.getState();
    expect(state.positions[0]?.id).toContain("pos-local-");
    expect(state.positions[0]?.name).toBe("新建职位");
    expect(state.selectedPositionId).toBe(state.positions[0]?.id);
    expect(state.positionDraft?.name).toBe("新建职位");
  });

  it("savePositionDraft 未持久占位走创建,成功后重载清单", async () => {
    const created = { ...POSITION_VIEW, id: "pos-new", name: "示例职位乙" };
    const fetchMock = stubContractFetch({
      "POST /api/admin/positions": { ok: true, data: created },
    });
    usePositionStore.setState({
      positions: [{ ...POSITION_VIEW, id: "pos-local-1", name: "示例职位乙" }],
      selectedPositionId: "pos-local-1",
      positionDraft: {
        id: "pos-local-1",
        name: "示例职位乙",
        basePrompt: "提示词原文",
      },
    });

    const result = await usePositionStore.getState().savePositionDraft();

    expect(result?.ok).toBe(true);
    // 创建 POST + 成功后重载清单 GET(对齐 store 既有「成功后重载」先例)
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("deletePosition 命中行硬删并清选中与草稿", async () => {
    stubContractFetch({ "DELETE /api/admin/positions/pos-1": { ok: true } });
    usePositionStore.setState({
      positions: [POSITION_VIEW],
      selectedPositionId: "pos-1",
      positionDraft: {
        id: "pos-1",
        name: "示例职位甲",
        basePrompt: "提示词原文",
      },
    });

    const result = await usePositionStore.getState().deletePosition();

    expect(result?.ok).toBe(true);
    expect(usePositionStore.getState().positions).toEqual([]);
    expect(usePositionStore.getState().selectedPositionId).toBeNull();
    expect(usePositionStore.getState().positionDraft).toBeNull();
  });
});

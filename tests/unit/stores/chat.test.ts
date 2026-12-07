/**
 * chat store 测试:fetch 全桩(vi.stubGlobal),断言 agent 装载与目标解析
 * 编排——默认选最新创建 agent、无会话自动创建、空清单落空态、失败契约结果
 * 透传;消息流不归本 store,不在此测。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR, type ApiResult } from "@/common/error";
import { useChatStore } from "@/stores/chat";

function contractBody(payload: ApiResult<unknown>): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** 按 URL 桩契约端点:agents 会话双读与创建写各自落键。 */
function stubContractFetch(byUrl: Record<string, ApiResult<unknown>>) {
  const fetchMock = vi.fn(async (url: string | URL) =>
    contractBody(byUrl[String(url)] ?? { ok: true }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  useChatStore.setState(useChatStore.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const agentsFixture = [
  {
    id: "agt-old",
    name: "student-buddy",
    createdAt: "2026-11-30T13:22:47.383125",
  },
  {
    id: "agt-new",
    name: "student-buddy",
    createdAt: "2026-12-02T09:26:00.000000",
  },
];

describe("loadAgents 装载编排", () => {
  it("双读成功默认选定最新创建 agent 并落其最近会话,loaded 落定", async () => {
    stubContractFetch({
      "/api/chat/agents": { ok: true, data: agentsFixture },
      "/api/chat/sessions?agentId=agt-new": {
        ok: true,
        data: [
          {
            id: "s-1",
            name: null,
            isRunning: false,
            updatedAt: "2026-12-01T08:00:00Z",
          },
          {
            id: "s-2",
            name: "周会话",
            isRunning: true,
            updatedAt: "2026-12-02T08:00:00Z",
          },
        ],
      },
    });

    const result = await useChatStore.getState().loadAgents();

    expect(result).toMatchObject({ ok: true });
    const state = useChatStore.getState();
    // 重复种子多建 agent 时取最新创建的一个作会话作用域
    expect(state.target).toEqual({ agentId: "agt-new", sessionId: "s-1" });
    expect(state.selectedAgentId).toBe("agt-new");
    expect(state.loaded).toBe(true);
    expect(state.agents).toHaveLength(2);
  });

  it("agent 清单为空 → loaded 落定空目标,不再发起会话读", async () => {
    const fetchMock = stubContractFetch({
      "/api/chat/agents": { ok: true, data: [] },
    });

    await useChatStore.getState().loadAgents();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useChatStore.getState().target).toBeNull();
    expect(useChatStore.getState().loaded).toBe(true);
  });

  it("agent 清单读失败 → 契约结果透传,loaded 不落定", async () => {
    stubContractFetch({
      "/api/chat/agents": { ok: false, error: API_ERROR.LOAD_FAILED },
    });

    const result = await useChatStore.getState().loadAgents();

    expect(result).toMatchObject({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useChatStore.getState().loaded).toBe(false);
  });
});

describe("selectAgent 目标解析编排", () => {
  it("改选 agent 取其最近会话写 target", async () => {
    stubContractFetch({
      "/api/chat/sessions?agentId=agt-old": {
        ok: true,
        data: [
          {
            id: "s-9",
            name: "旧会话",
            isRunning: false,
            updatedAt: "2026-11-30T08:00:00Z",
          },
        ],
      },
    });

    await useChatStore.getState().selectAgent("agt-old");

    const state = useChatStore.getState();
    expect(state.selectedAgentId).toBe("agt-old");
    expect(state.target).toEqual({ agentId: "agt-old", sessionId: "s-9" });
  });

  it("改选 agent 名下无会话 → 自动创建会话写 target", async () => {
    const fetchMock = stubContractFetch({
      "/api/chat/sessions?agentId=agt-new": { ok: true, data: [] },
      "/api/chat/sessions": { ok: true, data: { id: "s-new" } },
    });

    await useChatStore.getState().selectAgent("agt-new");

    expect(
      fetchMock.mock.calls.some(
        ([url]) => String(url) === "/api/chat/sessions",
      ),
    ).toBe(true);
    expect(useChatStore.getState().target).toEqual({
      agentId: "agt-new",
      sessionId: "s-new",
    });
  });

  it("自动创建失败 → 契约结果透传,target 不写", async () => {
    stubContractFetch({
      "/api/chat/sessions?agentId=agt-new": { ok: true, data: [] },
      "/api/chat/sessions": { ok: false, error: API_ERROR.SAVE_FAILED },
    });

    const result = await useChatStore.getState().selectAgent("agt-new");

    expect(result).toMatchObject({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useChatStore.getState().target).toBeNull();
  });
});

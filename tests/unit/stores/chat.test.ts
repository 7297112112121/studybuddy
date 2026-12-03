/**
 * chat store 测试:fetch 全桩(vi.stubGlobal),断言装载编排——目标默认
 * 首会话、空列表落空态、失败契约结果透传;消息流不归本 store,不在此测。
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

/** 按 URL 桩契约端点:agents 与 sessions 双读各自落键。 */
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

describe("loadSessions 装载编排", () => {
  it("双读成功默认选中首会话,loaded 落定", async () => {
    stubContractFetch({
      "/api/chat/agents": {
        ok: true,
        data: [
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
        ],
      },
      "/api/chat/sessions?agentId=agt-new": {
        ok: true,
        data: [
          { id: "s-1", name: null, isRunning: false, updatedAt: "2026-12-01T08:00:00Z" },
          { id: "s-2", name: "周会话", isRunning: true, updatedAt: "2026-12-02T08:00:00Z" },
        ],
      },
    });

    const result = await useChatStore.getState().loadSessions();

    expect(result).toMatchObject({ ok: true });
    const state = useChatStore.getState();
    // 重复种子多建 agent 时取最新创建的一个作会话作用域
    expect(state.target).toEqual({ agentId: "agt-new", sessionId: "s-1" });
    expect(state.loaded).toBe(true);
    expect(state.sessions).toHaveLength(2);
  });

  it("无 agent(空列表)落空目标空态,不再发起会话读", async () => {
    const fetchMock = stubContractFetch({
      "/api/chat/agents": { ok: true, data: [] },
    });

    await useChatStore.getState().loadSessions();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useChatStore.getState().target).toBeNull();
    expect(useChatStore.getState().loaded).toBe(true);
  });

  it("agent 在场但会话空列表落空目标空态", async () => {
    stubContractFetch({
      "/api/chat/agents": {
        ok: true,
        data: [
          {
            id: "agt-1",
            name: "student-buddy",
            createdAt: "2026-12-01T08:00:00.000000",
          },
        ],
      },
      "/api/chat/sessions?agentId=agt-1": { ok: true, data: [] },
    });

    await useChatStore.getState().loadSessions();

    expect(useChatStore.getState().target).toBeNull();
    expect(useChatStore.getState().loaded).toBe(true);
  });

  it("agents 读失败透传失败契约结果,不落装载态", async () => {
    stubContractFetch({
      "/api/chat/agents": { ok: false, error: API_ERROR.LOAD_FAILED },
    });

    const result = await useChatStore.getState().loadSessions();

    expect(result).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useChatStore.getState().loaded).toBe(false);
    expect(useChatStore.getState().target).toBeNull();
  });

  it("会话读失败透传失败契约结果,不落装载态", async () => {
    stubContractFetch({
      "/api/chat/agents": {
        ok: true,
        data: [
          {
            id: "agt-1",
            name: "student-buddy",
            createdAt: "2026-12-01T08:00:00.000000",
          },
        ],
      },
      "/api/chat/sessions?agentId=agt-1": {
        ok: false,
        error: API_ERROR.LOAD_FAILED,
      },
    });

    const result = await useChatStore.getState().loadSessions();

    expect(result).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useChatStore.getState().loaded).toBe(false);
  });
});

describe("selectTarget 选中落定", () => {
  it("写入选中目标", () => {
    useChatStore.getState().selectTarget({ agentId: "agt-1", sessionId: "s-9" });

    expect(useChatStore.getState().target).toEqual({
      agentId: "agt-1",
      sessionId: "s-9",
    });
  });
});

describe("createSession 创建编排", () => {
  const AGENTS = {
    "/api/chat/agents": {
      ok: true,
      data: [
        {
          id: "agt-new",
          name: "student-buddy",
          createdAt: "2026-12-02T09:26:00.000000",
        },
        {
          id: "agt-old",
          name: "student-buddy",
          createdAt: "2026-11-30T13:22:47.383125",
        },
      ],
    },
  } satisfies Record<string, ApiResult<unknown>>;

  it("创建成功:POST 发出后重载清单并显式选中新会话", async () => {
    const fetchMock = stubContractFetch({
      ...AGENTS,
      // 创建 POST 落无 query 的集合路径;重载读带 query,同 URL 按方法区分
      "/api/chat/sessions": { ok: true, data: { id: "s-new" } },
      "/api/chat/sessions?agentId=agt-new": {
        ok: true,
        data: [
          {
            id: "s-new",
            name: null,
            isRunning: false,
            updatedAt: "2026-12-03T08:00:00Z",
          },
        ],
      },
    });
    useChatStore.setState({ agents: AGENTS["/api/chat/agents"].data });

    const result = await useChatStore.getState().createSession();

    expect(result).toEqual({ ok: true, data: { id: "s-new" } });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/chat/sessions",
      expect.objectContaining({ method: "POST" }),
    );
    const state = useChatStore.getState();
    expect(state.target).toEqual({ agentId: "agt-new", sessionId: "s-new" });
    expect(state.sessions).toHaveLength(1);
  });

  it("创建失败:契约结果透传,target 与清单不动", async () => {
    stubContractFetch({
      ...AGENTS,
      "/api/chat/sessions": { ok: false, error: API_ERROR.SAVE_FAILED },
    });
    useChatStore.setState({
      agents: AGENTS["/api/chat/agents"].data,
      target: { agentId: "agt-new", sessionId: "s-keep" },
    });

    const result = await useChatStore.getState().createSession();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useChatStore.getState().target).toEqual({
      agentId: "agt-new",
      sessionId: "s-keep",
    });
  });

  it("无 agent 落空:返回 null 不发请求", async () => {
    const fetchMock = stubContractFetch({});

    const result = await useChatStore.getState().createSession();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

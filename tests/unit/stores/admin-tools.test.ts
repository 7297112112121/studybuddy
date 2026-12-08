/**
 * admin store 工具域编排测试:fetch 全桩(vi.stubGlobal),断言工具清单
 * 装载与竞态、保存创建/更新分派(JSON 可变区折算)、启停与禁用确认弹窗
 * 编排、agent 工具集装载与整组替换。编排壳当前为 TODO 占位(设计骨架),
 * 本文件预期运行结果全红,等待实现轨填充;面板呈现归组件测试轨。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR, type AiErrorCode } from "@/ai/error";
import { API_ERROR, type ApiErrorCode, type ApiResult } from "@/common/error";
import { EMPTY_TOOL_DRAFT, type ToolDraft } from "@/features/admin/utils";
import type { AdminToolView } from "@/validation/admin";
import { useAdminStore } from "@/stores/admin";

type StubPayload =
  ApiResult<unknown, ApiErrorCode | AiErrorCode> | { ok: true };

function contractBody(payload: StubPayload): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** 按 URL+方法桩契约端点;载荷捕获供提交形状断言。 */
function stubContractFetch(byKey: Record<string, StubPayload> = {}) {
  const fetchMock = vi.fn(
    async (
      url: string | URL | Request,
      init?: RequestInit,
    ): Promise<Response> => {
      const href = typeof url === "string" ? url : url.toString();
      const method = init?.method ?? "GET";
      const payload = byKey[`${method} ${href}`] ?? byKey[href] ?? { ok: true };
      return contractBody(payload);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  useAdminStore.setState(useAdminStore.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const INTERNAL_TOOL: AdminToolView = {
  id: "tool-1",
  category: "internal",
  key: "calendar_query",
  name: "日历查询",
  description: "查询用户日历空闲时段",
  enabled: true,
  isTeamDeveloped: true,
  connectionConfig: null,
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const MCP_STDIO_TOOL: AdminToolView = {
  id: "tool-2",
  category: "mcp",
  key: null,
  name: "代码运行器",
  description: "stdio 形态 mcp 工具",
  enabled: false,
  isTeamDeveloped: false,
  connectionConfig: {
    transport: "stdio",
    command: "docker",
    args: ["run", "srv"],
  },
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const STDIO_DRAFT: ToolDraft = {
  ...EMPTY_TOOL_DRAFT,
  name: "代码运行器",
  description: "stdio 形态 mcp 工具",
  isTeamDeveloped: false,
  transport: "stdio",
  command: "docker",
  argsText: '["run", "srv"]',
};

describe("loadTools 装载编排", () => {
  it("清单契约结果写入 tools 并清除装载失败标记", async () => {
    stubContractFetch({
      "GET /api/admin/tools": {
        ok: true,
        data: [INTERNAL_TOOL, MCP_STDIO_TOOL],
      },
    });

    const result = await useAdminStore.getState().loadTools();

    expect(result).toEqual({
      ok: true,
      data: [INTERNAL_TOOL, MCP_STDIO_TOOL],
    });
    expect(useAdminStore.getState().tools).toEqual([
      INTERNAL_TOOL,
      MCP_STDIO_TOOL,
    ]);
    expect(useAdminStore.getState().toolsLoadError).toBe(false);
  });

  it("失败契约结果透传并置 toolsLoadError", async () => {
    stubContractFetch({
      "GET /api/admin/tools": { ok: false, error: API_ERROR.LOAD_FAILED },
    });

    const result = await useAdminStore.getState().loadTools();

    expect(result).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useAdminStore.getState().toolsLoadError).toBe(true);
  });
});

describe("saveToolDraft 保存编排", () => {
  it("未持久占位走创建:JSON 可变区折算进连接配置,载荷形状对齐契约", async () => {
    const fetchMock = stubContractFetch({
      "POST /api/admin/tools": { ok: true, data: MCP_STDIO_TOOL },
    });
    useAdminStore.setState({
      selectedToolId: "tool-local-1",
      toolDraft: STDIO_DRAFT,
    });

    const result = await useAdminStore.getState().saveToolDraft();

    expect(result).toEqual({ ok: true, data: MCP_STDIO_TOOL });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/tools");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "代码运行器",
      description: "stdio 形态 mcp 工具",
      isTeamDeveloped: false,
      connectionConfig: {
        transport: "stdio",
        command: "docker",
        args: ["run", "srv"],
      },
    });
  });

  it("持久项走更新:PATCH 指向选中工具", async () => {
    const fetchMock = stubContractFetch({
      "PATCH /api/admin/tools/tool-2": { ok: true, data: MCP_STDIO_TOOL },
    });
    useAdminStore.setState({
      selectedToolId: "tool-2",
      toolDraft: STDIO_DRAFT,
    });

    const result = await useAdminStore.getState().saveToolDraft();

    expect(result).toEqual({ ok: true, data: MCP_STDIO_TOOL });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/tools/tool-2");
    expect(init.method).toBe("PATCH");
  });

  it("可选 JSON 区留空:折算省略 args/env 键,提交门不拦截", async () => {
    const fetchMock = stubContractFetch({
      "POST /api/admin/tools": { ok: true, data: MCP_STDIO_TOOL },
    });
    useAdminStore.setState({
      selectedToolId: "tool-local-1",
      toolDraft: {
        ...EMPTY_TOOL_DRAFT,
        name: "代码运行器",
        transport: "stdio",
        command: "docker",
      },
    });

    const result = await useAdminStore.getState().saveToolDraft();

    expect(result).toEqual({ ok: true, data: MCP_STDIO_TOOL });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      name: "代码运行器",
      description: "",
      isTeamDeveloped: false,
      connectionConfig: { transport: "stdio", command: "docker" },
    });
  });

  it("失败契约结果透传并置 toolSaveError", async () => {
    stubContractFetch({
      "POST /api/admin/tools": { ok: false, error: API_ERROR.SAVE_FAILED },
    });
    useAdminStore.setState({
      selectedToolId: "tool-local-1",
      toolDraft: STDIO_DRAFT,
    });

    const result = await useAdminStore.getState().saveToolDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useAdminStore.getState().toolSaveError).toBe(true);
  });
});

describe("toggleToolState 启停编排", () => {
  it("启用直置:POST state 携带 enabled=true 且不开确认弹窗", async () => {
    const fetchMock = stubContractFetch({
      "POST /api/admin/tools/tool-2/state": { ok: true, data: MCP_STDIO_TOOL },
    });
    useAdminStore.setState({ tools: [MCP_STDIO_TOOL] });

    const result = await useAdminStore
      .getState()
      .toggleToolState(MCP_STDIO_TOOL, true);

    expect(result).toEqual({ ok: true, data: MCP_STDIO_TOOL });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      enabled: true,
      confirmKick: false,
    });
    expect(useAdminStore.getState().kickAgents).toBeNull();
  });

  it("禁用有绑定的工具:先反查受影响名单,名单非空即开确认弹窗不提交", async () => {
    const fetchMock = stubContractFetch({
      "GET /api/admin/tools/tool-1/affected-agents": {
        ok: true,
        data: { agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }] },
      },
    });
    useAdminStore.setState({ tools: [INTERNAL_TOOL] });

    await useAdminStore.getState().toggleToolState(INTERNAL_TOOL, false);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useAdminStore.getState().kickAgents).toEqual([
      { agentId: "agt-1", agentName: "示例 agent 甲" },
    ]);
    expect(useAdminStore.getState().kickLoading).toBe(false);
  });

  it("禁用无绑定的工具:直接提交禁用,不开确认弹窗", async () => {
    const disabled: AdminToolView = { ...MCP_STDIO_TOOL, enabled: true };
    stubContractFetch({
      "GET /api/admin/tools/tool-2/affected-agents": {
        ok: true,
        data: { agents: [] },
      },
      "POST /api/admin/tools/tool-2/state": { ok: true, data: disabled },
    });
    useAdminStore.setState({ tools: [disabled] });

    const result = await useAdminStore
      .getState()
      .toggleToolState(disabled, false);

    expect(result).toEqual({ ok: true, data: disabled });
    expect(useAdminStore.getState().kickAgents).toBeNull();
  });
});

describe("confirmKick 确认踢出编排", () => {
  it("确认提交优先指向弹窗承载的待禁用工具(与选中态解耦)", async () => {
    const disabled: AdminToolView = { ...INTERNAL_TOOL, enabled: false };
    stubContractFetch({
      "POST /api/admin/tools/tool-1/state": { ok: true, data: disabled },
    });
    useAdminStore.setState({
      tools: [INTERNAL_TOOL, { ...MCP_STDIO_TOOL, enabled: true }],
      selectedToolId: "tool-2",
      pendingKickToolId: "tool-1",
      kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
    });

    const result = await useAdminStore.getState().confirmKick();

    expect(result).toEqual({ ok: true, data: disabled });
    expect(useAdminStore.getState().pendingKickToolId).toBeNull();
  });

  it("禁用有绑定的工具开弹窗时记下待禁用工具 id", async () => {
    stubContractFetch({
      "GET /api/admin/tools/tool-1/affected-agents": {
        ok: true,
        data: { agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }] },
      },
    });
    useAdminStore.setState({
      tools: [INTERNAL_TOOL],
      selectedToolId: "tool-2",
    });

    await useAdminStore.getState().toggleToolState(INTERNAL_TOOL, false);

    expect(useAdminStore.getState().pendingKickToolId).toBe("tool-1");
  });

  it("携带 confirmKick=true 提交禁用,成功后收口弹窗", async () => {
    const disabled: AdminToolView = { ...INTERNAL_TOOL, enabled: false };
    stubContractFetch({
      "POST /api/admin/tools/tool-1/state": { ok: true, data: disabled },
    });
    useAdminStore.setState({
      tools: [INTERNAL_TOOL],
      kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
    });

    const result = await useAdminStore.getState().confirmKick();

    expect(result).toEqual({ ok: true, data: disabled });
    expect(useAdminStore.getState().kickAgents).toBeNull();
    expect(useAdminStore.getState().toolToggling).toBe(false);
  });
});

describe("loadAgentTools 装载编排", () => {
  it("agent 当前工具集写入复选选中态", async () => {
    stubContractFetch({
      "GET /api/admin/agents/agt-1/tools": {
        ok: true,
        data: { toolIds: ["tool-1", "tool-2"] },
      },
    });

    const result = await useAdminStore.getState().loadAgentTools("agt-1");

    expect(result).toEqual({
      ok: true,
      data: { toolIds: ["tool-1", "tool-2"] },
    });
    expect(useAdminStore.getState().agentToolIds).toEqual(["tool-1", "tool-2"]);
  });
});

describe("persistAgentTools 整组替换编排", () => {
  it("PUT 携带整组 toolIds,成功载荷无 data", async () => {
    const fetchMock = stubContractFetch({
      "PUT /api/admin/agents/agt-1/tools": { ok: true },
    });
    useAdminStore.setState({ agentToolIds: ["tool-1", "tool-2"] });

    const result = await useAdminStore.getState().persistAgentTools("agt-1");

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/agents/agt-1/tools");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual({
      toolIds: ["tool-1", "tool-2"],
    });
  });

  it("失败契约结果透传:整组拒绝不落任何绑定(TOOL_DISABLED)", async () => {
    stubContractFetch({
      "PUT /api/admin/agents/agt-1/tools": {
        ok: false,
        error: AI_ERROR.TOOL_DISABLED,
      },
    });
    useAdminStore.setState({ agentToolIds: ["tool-1"] });

    const result = await useAdminStore.getState().persistAgentTools("agt-1");

    expect(result).toEqual({ ok: false, error: AI_ERROR.TOOL_DISABLED });
  });
});

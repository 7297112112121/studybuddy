/**
 * tool store 编排测试:fetch 全桩(vi.stubGlobal),断言工具清单装载与竞态、
 * 选中/占位/写回/放弃草稿、保存创建/更新分派(JSON 可变区折算)与提交门
 * 拦截、启停与禁用确认弹窗编排;面板呈现归组件测试轨。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AiErrorCode } from "@/share/ai/error";
import { API_ERROR, type ApiErrorCode, type ApiResult } from "@/config/error";
import {
  EMPTY_TOOL_DRAFT,
  type ToolDraft,
} from "@/feature/tool/domain/tool-draft";
import type { AdminToolView } from "@/feature/tool/validation";
import { useToolStore } from "@/feature/tool/presentation/store";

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
  useToolStore.setState(useToolStore.getInitialState(), true);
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
  toolGroupKey: "calendar_crud",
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
  toolGroupKey: null,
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

    const result = await useToolStore.getState().loadTools();

    expect(result).toEqual({
      ok: true,
      data: [INTERNAL_TOOL, MCP_STDIO_TOOL],
    });
    expect(useToolStore.getState().tools).toEqual([
      INTERNAL_TOOL,
      MCP_STDIO_TOOL,
    ]);
    expect(useToolStore.getState().toolsLoadError).toBe(false);
  });

  it("失败契约结果透传并置 toolsLoadError", async () => {
    stubContractFetch({
      "GET /api/admin/tools": { ok: false, error: API_ERROR.LOAD_FAILED },
    });

    const result = await useToolStore.getState().loadTools();

    expect(result).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useToolStore.getState().toolsLoadError).toBe(true);
  });
});

describe("saveToolDraft 保存编排", () => {
  it("未持久占位走创建:JSON 可变区折算进连接配置,载荷形状对齐契约", async () => {
    const fetchMock = stubContractFetch({
      "POST /api/admin/tools": { ok: true, data: MCP_STDIO_TOOL },
    });
    useToolStore.setState({
      selectedToolId: "tool-local-1",
      toolDraft: STDIO_DRAFT,
    });

    const result = await useToolStore.getState().saveToolDraft();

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
    useToolStore.setState({
      selectedToolId: "tool-2",
      toolDraft: STDIO_DRAFT,
    });

    const result = await useToolStore.getState().saveToolDraft();

    expect(result).toEqual({ ok: true, data: MCP_STDIO_TOOL });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/tools/tool-2");
    expect(init.method).toBe("PATCH");
  });

  it("可选 JSON 区留空:折算省略 args/env 键,提交门不拦截", async () => {
    const fetchMock = stubContractFetch({
      "POST /api/admin/tools": { ok: true, data: MCP_STDIO_TOOL },
    });
    useToolStore.setState({
      selectedToolId: "tool-local-1",
      toolDraft: {
        ...EMPTY_TOOL_DRAFT,
        name: "代码运行器",
        transport: "stdio",
        command: "docker",
      },
    });

    const result = await useToolStore.getState().saveToolDraft();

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
    useToolStore.setState({
      selectedToolId: "tool-local-1",
      toolDraft: STDIO_DRAFT,
    });

    const result = await useToolStore.getState().saveToolDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useToolStore.getState().toolSaveError).toBe(true);
  });
});

describe("toggleToolState 启停编排", () => {
  it("启用直置:POST state 携带 enabled=true 且不开确认弹窗", async () => {
    const fetchMock = stubContractFetch({
      "POST /api/admin/tools/tool-2/state": { ok: true, data: MCP_STDIO_TOOL },
    });
    useToolStore.setState({ tools: [MCP_STDIO_TOOL] });

    const result = await useToolStore
      .getState()
      .toggleToolState(MCP_STDIO_TOOL, true);

    expect(result).toEqual({ ok: true, data: MCP_STDIO_TOOL });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      enabled: true,
      confirmKick: false,
    });
    expect(useToolStore.getState().kickAgents).toBeNull();
  });

  it("禁用有绑定的工具:先反查受影响名单,名单非空即开确认弹窗不提交", async () => {
    const fetchMock = stubContractFetch({
      "GET /api/admin/tools/tool-1/affected-agents": {
        ok: true,
        data: { agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }] },
      },
    });
    useToolStore.setState({ tools: [INTERNAL_TOOL] });

    await useToolStore.getState().toggleToolState(INTERNAL_TOOL, false);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useToolStore.getState().kickAgents).toEqual([
      { agentId: "agt-1", agentName: "示例 agent 甲" },
    ]);
    expect(useToolStore.getState().kickLoading).toBe(false);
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
    useToolStore.setState({ tools: [disabled] });

    const result = await useToolStore
      .getState()
      .toggleToolState(disabled, false);

    expect(result).toEqual({ ok: true, data: disabled });
    expect(useToolStore.getState().kickAgents).toBeNull();
  });
});

describe("confirmKick 确认踢出编排", () => {
  it("确认提交优先指向弹窗承载的待禁用工具(与选中态解耦)", async () => {
    const disabled: AdminToolView = { ...INTERNAL_TOOL, enabled: false };
    stubContractFetch({
      "POST /api/admin/tools/tool-1/state": { ok: true, data: disabled },
    });
    useToolStore.setState({
      tools: [INTERNAL_TOOL, { ...MCP_STDIO_TOOL, enabled: true }],
      selectedToolId: "tool-2",
      pendingKickToolId: "tool-1",
      kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
    });

    const result = await useToolStore.getState().confirmKick();

    expect(result).toEqual({ ok: true, data: disabled });
    expect(useToolStore.getState().pendingKickToolId).toBeNull();
  });

  it("禁用有绑定的工具开弹窗时记下待禁用工具 id", async () => {
    stubContractFetch({
      "GET /api/admin/tools/tool-1/affected-agents": {
        ok: true,
        data: { agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }] },
      },
    });
    useToolStore.setState({
      tools: [INTERNAL_TOOL],
      selectedToolId: "tool-2",
    });

    await useToolStore.getState().toggleToolState(INTERNAL_TOOL, false);

    expect(useToolStore.getState().pendingKickToolId).toBe("tool-1");
  });

  it("携带 confirmKick=true 提交禁用,成功后收口弹窗", async () => {
    const disabled: AdminToolView = { ...INTERNAL_TOOL, enabled: false };
    stubContractFetch({
      "POST /api/admin/tools/tool-1/state": { ok: true, data: disabled },
    });
    useToolStore.setState({
      tools: [INTERNAL_TOOL],
      kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
    });

    const result = await useToolStore.getState().confirmKick();

    expect(result).toEqual({ ok: true, data: disabled });
    expect(useToolStore.getState().kickAgents).toBeNull();
    expect(useToolStore.getState().toolToggling).toBe(false);
  });
});

describe("store 初始状态(工具域)", () => {
  it("初始状态各失败与进行中标记干净、集合为空、选中为空", () => {
    const state = useToolStore.getInitialState();
    expect(state.tools).toEqual([]);
    expect(state.toolsLoadError).toBe(false);
    expect(state.selectedToolId).toBeNull();
    expect(state.toolDraft).toBeNull();
    expect(state.toolFieldErrors).toEqual([]);
    expect(state.toolSaveError).toBe(false);
    expect(state.toolToggling).toBe(false);
    expect(state.kickAgents).toBeNull();
    expect(state.kickLoading).toBe(false);
    expect(state.pendingKickToolId).toBeNull();
  });
});

describe("selectTool 选中与未命中", () => {
  it("选中还原选中项全量草稿并清失败标记(stdio 形态)", () => {
    useToolStore.setState({
      tools: [INTERNAL_TOOL, MCP_STDIO_TOOL],
      selectedToolId: null,
      toolDraft: null,
      toolSaveError: true,
      toolFieldErrors: ["url"],
    });

    useToolStore.getState().selectTool("tool-2");

    const state = useToolStore.getState();
    expect(state.selectedToolId).toBe("tool-2");
    expect(state.toolDraft).toEqual({
      name: "代码运行器",
      description: "stdio 形态 mcp 工具",
      isTeamDeveloped: false,
      transport: "stdio",
      url: "",
      headersText: "",
      command: "docker",
      argsText: '[\n  "run",\n  "srv"\n]',
      envText: "{}",
    });
    expect(state.toolSaveError).toBe(false);
    expect(state.toolFieldErrors).toEqual([]);
  });

  it("选中不存在的工具无操作", () => {
    useToolStore.setState({ tools: [MCP_STDIO_TOOL] });

    useToolStore.getState().selectTool("nope");

    const state = useToolStore.getState();
    expect(state.selectedToolId).toBeNull();
    expect(state.toolDraft).toBeNull();
  });
});

describe("createTool 占位契约", () => {
  it("占位草稿逐字段对齐 EMPTY_TOOL_DRAFT 并清失败标记", () => {
    useToolStore.setState({
      toolSaveError: true,
      toolFieldErrors: ["name"],
    });

    useToolStore.getState().createTool("新建工具");

    const state = useToolStore.getState();
    expect(state.selectedToolId?.startsWith("tool-local-")).toBe(true);
    expect(state.toolDraft).toEqual({ ...EMPTY_TOOL_DRAFT, name: "新建工具" });
    expect(state.toolSaveError).toBe(false);
    expect(state.toolFieldErrors).toEqual([]);
  });

  it("连续创建序号单调递增", () => {
    useToolStore.getState().createTool("甲");
    const first = useToolStore.getState().selectedToolId;
    useToolStore.getState().createTool("乙");
    const second = useToolStore.getState().selectedToolId;

    const firstSeq = Number(first?.slice("tool-local-".length));
    const secondSeq = Number(second?.slice("tool-local-".length));
    expect(firstSeq).toBeGreaterThan(0);
    expect(secondSeq).toBeGreaterThan(firstSeq);
  });
});

describe("setToolDraft 整对象写回", () => {
  it("草稿写回并清字段错误", () => {
    useToolStore.setState({ toolFieldErrors: ["url"] });

    useToolStore.getState().setToolDraft(STDIO_DRAFT);

    const state = useToolStore.getState();
    expect(state.toolDraft).toEqual(STDIO_DRAFT);
    expect(state.toolFieldErrors).toEqual([]);
  });
});

describe("saveToolDraft 前置守卫", () => {
  it("无选中保存为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch();
    useToolStore.setState({ selectedToolId: null, toolDraft: STDIO_DRAFT });

    const result = await useToolStore.getState().saveToolDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("无草稿保存为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch();
    useToolStore.setState({ selectedToolId: "tool-2", toolDraft: null });

    const result = await useToolStore.getState().saveToolDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("提交门不过逐字段拦截:不发请求置字段错误", async () => {
    const fetchMock = stubContractFetch();
    useToolStore.setState({
      selectedToolId: "tool-local-1",
      toolDraft: {
        ...EMPTY_TOOL_DRAFT,
        transport: "stdio",
        argsText: "[1]",
        envText: '{"count":1}',
      },
    });

    const result = await useToolStore.getState().saveToolDraft();

    expect(result).toBeNull();
    expect(useToolStore.getState().toolFieldErrors).toEqual([
      "name",
      "command",
      "args",
      "env",
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("saveToolDraft 创建分支成败", () => {
  it("创建成功清保存失败标记", async () => {
    stubContractFetch({
      "POST /api/admin/tools": { ok: true, data: MCP_STDIO_TOOL },
    });
    useToolStore.setState({
      selectedToolId: "tool-local-1",
      toolDraft: STDIO_DRAFT,
      toolSaveError: true,
    });

    const result = await useToolStore.getState().saveToolDraft();

    expect(result).toEqual({ ok: true, data: MCP_STDIO_TOOL });
    expect(useToolStore.getState().toolSaveError).toBe(false);
  });
});

describe("saveToolDraft 更新分支成败", () => {
  it("更新成功清保存失败标记", async () => {
    stubContractFetch({
      "PATCH /api/admin/tools/tool-2": { ok: true, data: MCP_STDIO_TOOL },
    });
    useToolStore.setState({
      selectedToolId: "tool-2",
      toolDraft: STDIO_DRAFT,
      toolSaveError: true,
    });

    const result = await useToolStore.getState().saveToolDraft();

    expect(result).toEqual({ ok: true, data: MCP_STDIO_TOOL });
    expect(useToolStore.getState().toolSaveError).toBe(false);
  });

  it("更新失败透传并置 toolSaveError", async () => {
    stubContractFetch({
      "PATCH /api/admin/tools/tool-2": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useToolStore.setState({
      selectedToolId: "tool-2",
      toolDraft: STDIO_DRAFT,
    });

    const result = await useToolStore.getState().saveToolDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useToolStore.getState().toolSaveError).toBe(true);
  });
});

describe("discardToolDraft 放弃还原", () => {
  it("草稿还原为选中项全量原值并清失败标记", () => {
    useToolStore.setState({
      tools: [INTERNAL_TOOL, MCP_STDIO_TOOL],
      selectedToolId: "tool-2",
      toolDraft: { ...EMPTY_TOOL_DRAFT, name: "改过的名" },
      toolSaveError: true,
      toolFieldErrors: ["url"],
    });

    useToolStore.getState().discardToolDraft();

    const state = useToolStore.getState();
    expect(state.toolDraft).toEqual({
      name: "代码运行器",
      description: "stdio 形态 mcp 工具",
      isTeamDeveloped: false,
      transport: "stdio",
      url: "",
      headersText: "",
      command: "docker",
      argsText: '[\n  "run",\n  "srv"\n]',
      envText: "{}",
    });
    expect(state.toolSaveError).toBe(false);
    expect(state.toolFieldErrors).toEqual([]);
  });

  it("选中项不在清单时放弃为空操作", () => {
    useToolStore.setState({
      tools: [],
      selectedToolId: "nope",
      toolDraft: STDIO_DRAFT,
    });

    useToolStore.getState().discardToolDraft();

    expect(useToolStore.getState().toolDraft).toEqual(STDIO_DRAFT);
  });
});

describe("toggleToolState 启用分支成败", () => {
  it("启用请求在途期间 toolToggling 置位,落定后清除并写回视图", async () => {
    const enabled: AdminToolView = { ...MCP_STDIO_TOOL, enabled: true };
    let resolvePost!: (response: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolvePost = resolve;
          }),
      ),
    );
    useToolStore.setState({ tools: [INTERNAL_TOOL, MCP_STDIO_TOOL] });

    const pending = useToolStore
      .getState()
      .toggleToolState(MCP_STDIO_TOOL, true);
    expect(useToolStore.getState().toolToggling).toBe(true);

    resolvePost(contractBody({ ok: true, data: enabled }));
    const result = await pending;

    expect(result).toEqual({ ok: true, data: enabled });
    const state = useToolStore.getState();
    expect(state.tools).toEqual([INTERNAL_TOOL, enabled]);
    expect(state.toolToggling).toBe(false);
    expect(state.kickAgents).toBeNull();
  });

  it("启用失败透传并清进行中标记", async () => {
    stubContractFetch({
      "POST /api/admin/tools/tool-2/state": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useToolStore.setState({ tools: [MCP_STDIO_TOOL] });

    const result = await useToolStore
      .getState()
      .toggleToolState(MCP_STDIO_TOOL, true);

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useToolStore.getState().toolToggling).toBe(false);
    expect(useToolStore.getState().tools).toEqual([MCP_STDIO_TOOL]);
  });
});

describe("toggleToolState 禁用分支成败", () => {
  it("禁用直置成功:提交载荷携带 enabled=false 与 confirmKick=false,清单写回视图", async () => {
    const enabled: AdminToolView = { ...MCP_STDIO_TOOL, enabled: true };
    const disabled: AdminToolView = { ...MCP_STDIO_TOOL, enabled: false };
    const fetchMock = stubContractFetch({
      "GET /api/admin/tools/tool-2/affected-agents": {
        ok: true,
        data: { agents: [] },
      },
      "POST /api/admin/tools/tool-2/state": { ok: true, data: disabled },
    });
    useToolStore.setState({ tools: [INTERNAL_TOOL, enabled] });

    const result = await useToolStore
      .getState()
      .toggleToolState(enabled, false);

    expect(result).toEqual({ ok: true, data: disabled });
    const postCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "POST",
    );
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({
      enabled: false,
      confirmKick: false,
    });
    const state = useToolStore.getState();
    expect(state.tools).toEqual([INTERNAL_TOOL, disabled]);
    expect(state.toolToggling).toBe(false);
    expect(state.kickAgents).toBeNull();
  });

  it("反查受影响名单失败:清进行中标记且不发禁用请求", async () => {
    const fetchMock = stubContractFetch({
      "GET /api/admin/tools/tool-2/affected-agents": {
        ok: false,
        error: API_ERROR.LOAD_FAILED,
      },
    });
    useToolStore.setState({ tools: [MCP_STDIO_TOOL] });

    const result = await useToolStore
      .getState()
      .toggleToolState(MCP_STDIO_TOOL, false);

    expect(result).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useToolStore.getState().toolToggling).toBe(false);
    const postCalls = fetchMock.mock.calls.filter(
      (call) => (call[1]?.method ?? "GET") === "POST",
    );
    expect(postCalls).toHaveLength(0);
  });

  it("禁用提交失败:透传并清进行中标记,清单保留", async () => {
    stubContractFetch({
      "GET /api/admin/tools/tool-2/affected-agents": {
        ok: true,
        data: { agents: [] },
      },
      "POST /api/admin/tools/tool-2/state": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useToolStore.setState({ tools: [MCP_STDIO_TOOL] });

    const result = await useToolStore
      .getState()
      .toggleToolState(MCP_STDIO_TOOL, false);

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const state = useToolStore.getState();
    expect(state.toolToggling).toBe(false);
    expect(state.tools).toEqual([MCP_STDIO_TOOL]);
    expect(state.kickAgents).toBeNull();
  });

  it("禁用有绑定开弹窗:清进行中与反查标记,记下待禁用工具 id", async () => {
    stubContractFetch({
      "GET /api/admin/tools/tool-1/affected-agents": {
        ok: true,
        data: { agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }] },
      },
    });
    useToolStore.setState({
      tools: [INTERNAL_TOOL, MCP_STDIO_TOOL],
      toolToggling: true,
      kickLoading: true,
    });

    const result = await useToolStore
      .getState()
      .toggleToolState(INTERNAL_TOOL, false);

    expect(result).toBeNull();
    const state = useToolStore.getState();
    expect(state.kickAgents).toEqual([
      { agentId: "agt-1", agentName: "示例 agent 甲" },
    ]);
    expect(state.kickLoading).toBe(false);
    expect(state.toolToggling).toBe(false);
    expect(state.pendingKickToolId).toBe("tool-1");
    expect(state.toolDraft).toBeNull();
  });
});

describe("confirmKick 编排", () => {
  it("提交载荷携带 enabled=false 与 confirmKick=true,成功后写回清单并收口弹窗", async () => {
    const disabled: AdminToolView = { ...INTERNAL_TOOL, enabled: false };
    const fetchMock = stubContractFetch({
      "POST /api/admin/tools/tool-1/state": { ok: true, data: disabled },
    });
    useToolStore.setState({
      tools: [INTERNAL_TOOL, MCP_STDIO_TOOL],
      selectedToolId: null,
      pendingKickToolId: null,
      kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
    });

    const result = await useToolStore.getState().confirmKick();

    expect(result).toEqual({ ok: true, data: disabled });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/tools/tool-1/state");
    expect(JSON.parse(init.body as string)).toEqual({
      enabled: false,
      confirmKick: true,
    });
    const state = useToolStore.getState();
    expect(state.tools).toEqual([disabled, MCP_STDIO_TOOL]);
    expect(state.kickAgents).toBeNull();
    expect(state.pendingKickToolId).toBeNull();
    expect(state.toolToggling).toBe(false);
  });

  it("失败透传:清进行中标记但弹窗保持打开", async () => {
    stubContractFetch({
      "POST /api/admin/tools/tool-1/state": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useToolStore.setState({
      tools: [INTERNAL_TOOL],
      pendingKickToolId: "tool-1",
      kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
      toolToggling: true,
    });

    const result = await useToolStore.getState().confirmKick();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const state = useToolStore.getState();
    expect(state.toolToggling).toBe(false);
    expect(state.kickAgents).toEqual([
      { agentId: "agt-1", agentName: "示例 agent 甲" },
    ]);
    expect(state.pendingKickToolId).toBe("tool-1");
  });

  it("无待禁用工具且清单无启用态工具:空操作返回 null", async () => {
    const fetchMock = stubContractFetch();
    useToolStore.setState({
      tools: [{ ...INTERNAL_TOOL, enabled: false }],
      selectedToolId: null,
      pendingKickToolId: null,
    });

    const result = await useToolStore.getState().confirmKick();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("cancelKick 取消弹窗", () => {
  it("清空弹窗载荷与待禁用工具 id", () => {
    useToolStore.setState({
      kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
      pendingKickToolId: "tool-1",
    });

    useToolStore.getState().cancelKick();

    const state = useToolStore.getState();
    expect(state.kickAgents).toBeNull();
    expect(state.pendingKickToolId).toBeNull();
  });
});

describe("toggleGroupState 组级启停编排(S-12)", () => {
  it("启用直置:POST state 携带 enabled=true 与 confirmKick=false,成员行写回清单", async () => {
    const disabledGroup: AdminToolView = { ...INTERNAL_TOOL, enabled: false };
    const fetchMock = stubContractFetch({
      "POST /api/admin/tool-groups/calendar_crud/state": {
        ok: true,
        data: {
          groupKey: "calendar_crud",
          name: "日程CRUD",
          memberToolIds: ["tool-1"],
          enabled: true,
        },
      },
    });
    useToolStore.setState({ tools: [disabledGroup, MCP_STDIO_TOOL] });

    await useToolStore
      .getState()
      .toggleGroupState("calendar_crud", true);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/admin/tool-groups/calendar_crud/state");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      enabled: true,
      confirmKick: false,
    });
    const state = useToolStore.getState();
    expect(state.tools).toEqual([INTERNAL_TOOL, MCP_STDIO_TOOL]);
    expect(state.toolToggling).toBe(false);
    expect(state.groupKickAgents).toBeNull();
  });

  it("停用有绑定的组:先反查组受影响名单,名单非空即开确认弹窗不提交", async () => {
    const fetchMock = stubContractFetch({
      "GET /api/admin/tool-groups/calendar_crud/affected-agents": {
        ok: true,
        data: { agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }] },
      },
    });
    useToolStore.setState({ tools: [INTERNAL_TOOL] });

    const result = await useToolStore
      .getState()
      .toggleGroupState("calendar_crud", false);

    expect(result).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const state = useToolStore.getState();
    expect(state.groupKickAgents).toEqual([
      { agentId: "agt-1", agentName: "示例 agent 甲" },
    ]);
    expect(state.pendingKickGroupKey).toBe("calendar_crud");
    expect(state.groupKickLoading).toBe(false);
    expect(state.toolToggling).toBe(false);
  });

  it("停用无绑定的组:直接提交停用不开弹窗,成员行写回清单", async () => {
    const enabledTool: AdminToolView = { ...INTERNAL_TOOL, enabled: true };
    stubContractFetch({
      "GET /api/admin/tool-groups/calendar_crud/affected-agents": {
        ok: true,
        data: { agents: [] },
      },
      "POST /api/admin/tool-groups/calendar_crud/state": {
        ok: true,
        data: {
          groupKey: "calendar_crud",
          name: "日程CRUD",
          memberToolIds: ["tool-1"],
          enabled: false,
        },
      },
    });
    useToolStore.setState({ tools: [enabledTool] });

    const result = await useToolStore
      .getState()
      .toggleGroupState("calendar_crud", false);

    expect(result).toMatchObject({ ok: true });
    expect(useToolStore.getState().tools).toEqual([disabledTool()]);
  });

  it("反查组受影响名单失败:清进行中标记且不发停用请求", async () => {
    const fetchMock = stubContractFetch({
      "GET /api/admin/tool-groups/calendar_crud/affected-agents": {
        ok: false,
        error: API_ERROR.LOAD_FAILED,
      },
    });
    useToolStore.setState({ tools: [INTERNAL_TOOL], toolToggling: true });

    const result = await useToolStore
      .getState()
      .toggleGroupState("calendar_crud", false);

    expect(result).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useToolStore.getState().toolToggling).toBe(false);
    const postCalls = fetchMock.mock.calls.filter(
      (call) => (call[1]?.method ?? "GET") === "POST",
    );
    expect(postCalls).toHaveLength(0);
  });
});

describe("confirmGroupKick 组确认踢出编排(S-12)", () => {
  it("携带 confirmKick=true 提交组停用,成功后成员行写回清单并收口弹窗", async () => {
    const enabledTool: AdminToolView = { ...INTERNAL_TOOL, enabled: true };
    stubContractFetch({
      "POST /api/admin/tool-groups/calendar_crud/state": {
        ok: true,
        data: {
          groupKey: "calendar_crud",
          name: "日程CRUD",
          memberToolIds: ["tool-1"],
          enabled: false,
        },
      },
    });
    useToolStore.setState({
      tools: [enabledTool],
      groupKickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
      pendingKickGroupKey: "calendar_crud",
      toolToggling: true,
    });

    const result = await useToolStore.getState().confirmGroupKick();

    expect(result).toMatchObject({ ok: true });
    const state = useToolStore.getState();
    expect(state.tools).toEqual([disabledTool()]);
    expect(state.groupKickAgents).toBeNull();
    expect(state.pendingKickGroupKey).toBeNull();
    expect(state.toolToggling).toBe(false);
  });

  it("失败透传:清进行中标记但弹窗保持打开", async () => {
    stubContractFetch({
      "POST /api/admin/tool-groups/calendar_crud/state": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useToolStore.setState({
      tools: [INTERNAL_TOOL],
      groupKickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
      pendingKickGroupKey: "calendar_crud",
      toolToggling: true,
    });

    const result = await useToolStore.getState().confirmGroupKick();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const state = useToolStore.getState();
    expect(state.toolToggling).toBe(false);
    expect(state.groupKickAgents).toEqual([
      { agentId: "agt-1", agentName: "示例 agent 甲" },
    ]);
    expect(state.pendingKickGroupKey).toBe("calendar_crud");
  });
});

describe("cancelGroupKick 取消组弹窗", () => {
  it("清空组弹窗载荷与待停用组键", () => {
    useToolStore.setState({
      groupKickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
      pendingKickGroupKey: "calendar_crud",
    });

    useToolStore.getState().cancelGroupKick();

    const state = useToolStore.getState();
    expect(state.groupKickAgents).toBeNull();
    expect(state.pendingKickGroupKey).toBeNull();
  });
});

function disabledTool(): AdminToolView {
  return { ...INTERNAL_TOOL, enabled: false };
}

describe("loadTools 装载竞态", () => {
  it("并发装载过期响应整体丢弃:过期返回 null 且清单保持末次结果", async () => {
    let resolveFirst!: (response: Response) => void;
    let resolveSecond!: (response: Response) => void;
    let call = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            call += 1;
            if (call === 1) {
              resolveFirst = resolve;
            } else {
              resolveSecond = resolve;
            }
          }),
      ),
    );

    const firstResult = useToolStore.getState().loadTools();
    const secondResult = useToolStore.getState().loadTools();

    resolveSecond(contractBody({ ok: true, data: [MCP_STDIO_TOOL] }));
    expect(await secondResult).toEqual({ ok: true, data: [MCP_STDIO_TOOL] });
    expect(useToolStore.getState().tools).toEqual([MCP_STDIO_TOOL]);

    resolveFirst(contractBody({ ok: true, data: [INTERNAL_TOOL] }));
    expect(await firstResult).toBeNull();
    expect(useToolStore.getState().tools).toEqual([MCP_STDIO_TOOL]);
  });
});

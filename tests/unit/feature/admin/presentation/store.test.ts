/**
 * admin agent 配置持有层编排测试:fetch 全桩(vi.stubGlobal),断言清单
 * 装载与竞态丢弃、选中草稿还原(chatConfig 默认填充)、占位创建置顶、
 * 保存创建/更新双分支与保存链式提交(工具集/引导配置)、失败置位与放弃
 * 还原、删除编排、发布弹窗编排与 agent 工具集绑定段;面板呈现不归本
 * 持有层。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR, type AiErrorCode } from "@/share/ai/error";
import { API_ERROR, type ApiErrorCode, type ApiResult } from "@/config/error";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import { useAdminAgentsStore } from "@/feature/admin/presentation/store";

type StubPayload =
  ApiResult<unknown, ApiErrorCode | AiErrorCode> | { ok: true };

function contractBody(payload: StubPayload): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** 按 URL+方法桩契约端点:清单读与创建/更新/删除写各自落键;删除等
 *  无载荷写端点成功臂无 data,类型放宽为裸 ok 形态。 */
function stubContractFetch(
  byKey: Record<string, StubPayload> = {},
  responder?: (url: string, init: RequestInit | undefined) => StubPayload,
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
  useAdminAgentsStore.setState(useAdminAgentsStore.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const AGENT_VIEW = {
  id: "agt-1",
  name: "示例 agent 甲",
  systemPrompt: "提示词原文",
  createdAt: "2026-12-01T10:00:00",
  editable: true,
  chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
  modelConfigId: "cfg-1",
  published: true,
};

describe("loadAgents 装载编排", () => {
  it("清单写入与 loaded 落定,选中项草稿同步还原并补全配置默认", async () => {
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [AGENT_VIEW] },
    });
    useAdminAgentsStore.setState({ selectedId: "agt-1" });

    const result = await useAdminAgentsStore.getState().loadAgents();

    expect(result).toEqual({ ok: true, data: [AGENT_VIEW] });
    const state = useAdminAgentsStore.getState();
    expect(state.agents).toEqual([AGENT_VIEW]);
    expect(state.loaded).toBe(true);
    expect(state.draft?.name).toBe(AGENT_VIEW.name);
    expect(state.draft?.chatConfig).toEqual(AGENT_CHAT_CONFIG_DEFAULTS);
  });

  it("失败契约结果透传,loaded 落定", async () => {
    stubContractFetch({
      "/api/admin/agents": { ok: false, error: API_ERROR.LOAD_FAILED },
    });

    const result = await useAdminAgentsStore.getState().loadAgents();

    expect(result).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useAdminAgentsStore.getState().loaded).toBe(true);
    expect(useAdminAgentsStore.getState().agents).toEqual([]);
  });

  it("装载失败置 loadError,成功装载清错误标记", async () => {
    stubContractFetch({
      "/api/admin/agents": { ok: false, error: API_ERROR.LOAD_FAILED },
    });
    await useAdminAgentsStore.getState().loadAgents();
    expect(useAdminAgentsStore.getState().loadError).toBe(true);

    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [AGENT_VIEW] },
    });
    await useAdminAgentsStore.getState().loadAgents();
    expect(useAdminAgentsStore.getState().loadError).toBe(false);
  });

  it("并发装载过期响应整体丢弃(返回 null 且不覆盖清单)", async () => {
    let releaseFirst: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const fetchMock = vi.fn(async () => {
      if (fetchMock.mock.calls.length === 1) {
        await gate;
        return contractBody({ ok: true, data: [] });
      }
      return contractBody({ ok: true, data: [AGENT_VIEW] });
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = useAdminAgentsStore.getState().loadAgents();
    const second = useAdminAgentsStore.getState().loadAgents();
    releaseFirst();
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult).toBeNull();
    expect(secondResult).toEqual({ ok: true, data: [AGENT_VIEW] });
    expect(useAdminAgentsStore.getState().agents).toEqual([AGENT_VIEW]);
  });
});

describe("选中与占位创建", () => {
  it("selectAgent 置选中并以原值还原草稿(chatConfig 缺失补默认)", () => {
    useAdminAgentsStore.setState({ agents: [AGENT_VIEW], draft: null });

    useAdminAgentsStore.getState().selectAgent("agt-1");

    const state = useAdminAgentsStore.getState();
    expect(state.selectedId).toBe("agt-1");
    expect(state.draft?.name).toBe(AGENT_VIEW.name);
    expect(state.draft?.systemPrompt).toBe(AGENT_VIEW.systemPrompt);
    expect(state.draft?.chatConfig).toEqual(AGENT_CHAT_CONFIG_DEFAULTS);
    expect(state.saveError).toBe(false);
    expect(state.fieldErrors).toEqual([]);
  });

  it("createAgent 占位项置顶并选中,草稿按框架默认值预填", () => {
    useAdminAgentsStore.setState({ agents: [AGENT_VIEW] });

    useAdminAgentsStore.getState().createAgent("新建 Agent");

    const state = useAdminAgentsStore.getState();
    expect(state.agents).toHaveLength(2);
    expect(state.agents[0]?.name).toBe("新建 Agent");
    expect(state.agents[0]?.createdAt).toBe("");
    expect(state.selectedId).toBe(state.agents[0]?.id);
    expect(state.draft?.name).toBe("新建 Agent");
    expect(state.draft?.systemPrompt).toBe("");
    expect(state.draft?.chatConfig).toEqual(AGENT_CHAT_CONFIG_DEFAULTS);
  });

  it("setDraft 整对象写回并清字段错误", () => {
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      fieldErrors: ["name"],
      draft: { ...AGENT_VIEW, chatConfig: AGENT_CHAT_CONFIG_DEFAULTS },
    });

    const next = {
      ...AGENT_VIEW,
      systemPrompt: "改过",
      chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
    };
    useAdminAgentsStore.getState().setDraft(next);

    const state = useAdminAgentsStore.getState();
    expect(state.draft?.systemPrompt).toBe("改过");
    expect(state.fieldErrors).toEqual([]);
  });
});

describe("saveDraft 双分支", () => {
  it("未持久项走创建:回执换持久 id 后重载清单", async () => {
    useAdminAgentsStore.getState().createAgent("新建 Agent");
    const localId = useAdminAgentsStore.getState().selectedId;
    const fetchMock = stubContractFetch({}, (url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: true, data: { id: "agt-new" } };
      }
      return { ok: true, data: [AGENT_VIEW] };
    });
    useAdminAgentsStore.setState({
      draft: {
        ...AGENT_VIEW,
        id: localId ?? "",
        name: "正式名",
        systemPrompt: "提示词",
        createdAt: "",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: { id: "agt-new" } });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/agents",
      expect.objectContaining({ method: "POST" }),
    );
    expect(useAdminAgentsStore.getState().selectedId).toBe("agt-new");
    expect(useAdminAgentsStore.getState().saveError).toBe(false);
    // 保存链:create POST + 工具 PUT + 引导 PUT + 清单重载 GET
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    const reloadCall = fetchMock.mock.calls[3];
    expect(String(reloadCall?.[0])).toBe("/api/admin/agents");
    const toolsCall = fetchMock.mock.calls[1];
    expect(String(toolsCall?.[0])).toBe("/api/admin/agents/agt-new/tools");
    expect(localId).not.toBe("agt-new");
  });

  it("已持久项走更新:载荷就地写回视图", async () => {
    const updated = {
      ...AGENT_VIEW,
      name: "新名",
      systemPrompt: "新提示词",
      chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
    };
    stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: true, data: updated };
      }
      return { ok: true, data: [AGENT_VIEW] };
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...updated, id: "agt-1" },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: updated });
    const state = useAdminAgentsStore.getState();
    expect(state.agents[0]).toEqual(updated);
    expect(state.saveError).toBe(false);
  });

  it("保存失败置 saveError 且契约结果透传", async () => {
    stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: false, error: API_ERROR.SAVE_FAILED };
      }
      return { ok: true, data: [AGENT_VIEW] };
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: {
        ...AGENT_VIEW,
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useAdminAgentsStore.getState().saveError).toBe(true);
  });

  it("无选中项或无草稿保存为空操作(返回 null)", async () => {
    const fetchMock = stubContractFetch({});

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("空名保存前置拦截:不发请求置字段错误,输入变化即清除", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: {
        ...AGENT_VIEW,
        name: "   ",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminAgentsStore.getState().fieldErrors).toContain("name");

    useAdminAgentsStore.getState().setDraft({
      ...AGENT_VIEW,
      name: "正式名",
      chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
    });
    expect(useAdminAgentsStore.getState().fieldErrors).toEqual([]);
  });

  it("校验镜像不过逐字段拦截:比例越界与交叉约束不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: {
        ...AGENT_VIEW,
        chatConfig: {
          ...AGENT_CHAT_CONFIG_DEFAULTS,
          contextConfig: {
            ...AGENT_CHAT_CONFIG_DEFAULTS.contextConfig,
            triggerRatio: 1.2,
            reserveRatio: 1.5,
          },
        },
      },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminAgentsStore.getState().fieldErrors).toContain(
      "triggerRatio",
    );
    expect(useAdminAgentsStore.getState().fieldErrors).toContain(
      "reserveRatio",
    );
  });

  it("交叉约束拦截:开启借用缺展示文案不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: {
        ...AGENT_VIEW,
        chatConfig: {
          ...AGENT_CHAT_CONFIG_DEFAULTS,
          inviteConfig: { invitable: true, inviteDescription: null },
        },
      },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminAgentsStore.getState().fieldErrors).toContain(
      "inviteDescription",
    );
  });
});

describe("discardDraft 放弃还原", () => {
  it("草稿还原为选中项全量原值并清错误标记", () => {
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: {
        ...AGENT_VIEW,
        name: "改过",
        systemPrompt: "也改过",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
      saveError: true,
    });

    useAdminAgentsStore.getState().discardDraft();

    const state = useAdminAgentsStore.getState();
    expect(state.draft?.name).toBe(AGENT_VIEW.name);
    expect(state.draft?.systemPrompt).toBe(AGENT_VIEW.systemPrompt);
    expect(state.saveError).toBe(false);
    expect(state.fieldErrors).toEqual([]);
  });
});

describe("deleteAgent 删除编排", () => {
  it("持久项删除:发 DELETE 请求,成功后清单移除并清空选中与草稿", async () => {
    const fetchMock = stubContractFetch({
      "DELETE /api/admin/agents/agt-1": { ok: true },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...AGENT_VIEW, chatConfig: AGENT_CHAT_CONFIG_DEFAULTS },
    });

    const result = await useAdminAgentsStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/agents/agt-1",
      expect.objectContaining({ method: "DELETE" }),
    );
    const state = useAdminAgentsStore.getState();
    expect(state.agents).toEqual([]);
    expect(state.selectedId).toBeNull();
    expect(state.draft).toBeNull();
    expect(state.deleting).toBe(false);
  });

  it("删除失败:置 deleteError,清单与选中保留", async () => {
    stubContractFetch({
      "DELETE /api/admin/agents/agt-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.setState({ agents: [AGENT_VIEW], selectedId: "agt-1" });

    const result = await useAdminAgentsStore.getState().deleteAgent();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const state = useAdminAgentsStore.getState();
    expect(state.deleteError).toBe(true);
    expect(state.agents).toEqual([AGENT_VIEW]);
    expect(state.selectedId).toBe("agt-1");
    expect(state.deleting).toBe(false);
  });

  it("请求未决期间 deleting 置位,落定后清除", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn(async () => {
      await gate;
      return contractBody({ ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    useAdminAgentsStore.setState({ agents: [AGENT_VIEW], selectedId: "agt-1" });

    const pending = useAdminAgentsStore.getState().deleteAgent();
    expect(useAdminAgentsStore.getState().deleting).toBe(true);
    expect(useAdminAgentsStore.getState().deleteError).toBe(false);
    release();
    await pending;

    expect(useAdminAgentsStore.getState().deleting).toBe(false);
  });

  it("未持久占位项删除:纯本地移除不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.getState().createAgent("新建 Agent");

    const result = await useAdminAgentsStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    const state = useAdminAgentsStore.getState();
    expect(state.agents).toEqual([]);
    expect(state.selectedId).toBeNull();
  });

  it("无选中项删除为空操作(返回 null 且不发请求)", async () => {
    const fetchMock = stubContractFetch({});

    const result = await useAdminAgentsStore.getState().deleteAgent();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("saveDraft 模型绑定门", () => {
  it("未选模型拦截:fieldErrors 含 modelConfigId 且不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.getState().createAgent("新建 Agent");
    useAdminAgentsStore.setState({
      draft: {
        ...useAdminAgentsStore.getState().draft!,
        name: "正式名",
        systemPrompt: "提示词",
        modelConfigId: "",
      },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminAgentsStore.getState().fieldErrors).toContain(
      "modelConfigId",
    );
  });

  it("已选模型:创建载荷携带 modelConfigId", async () => {
    useAdminAgentsStore.getState().createAgent("新建 Agent");
    const localId = useAdminAgentsStore.getState().selectedId;
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: true, data: { id: "agt-new" } };
      }
      return { ok: true, data: [AGENT_VIEW] };
    });
    useAdminAgentsStore.setState({
      draft: {
        ...AGENT_VIEW,
        id: localId ?? "",
        name: "正式名",
        systemPrompt: "提示词",
        createdAt: "",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
        modelConfigId: "cfg-1",
      },
    });

    await useAdminAgentsStore.getState().saveDraft();

    const postCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "POST",
    );
    expect(JSON.parse(String(postCall?.[1]?.body))).toMatchObject({
      modelConfigId: "cfg-1",
    });
  });
});

const AGENT_VIEW_B = { ...AGENT_VIEW, id: "agt-2", name: "示例 agent 乙" };

const LOCAL_AGENT_VIEW = {
  id: "local-9",
  name: "在途占位",
  systemPrompt: "",
  createdAt: "",
  editable: true,
  chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
  modelConfigId: "",
  published: true,
};

describe("store 初始状态", () => {
  it("初始状态各失败与进行中标记干净、集合为空、选中为空", () => {
    const state = useAdminAgentsStore.getInitialState();
    expect(state.agents).toEqual([]);
    expect(state.selectedId).toBeNull();
    expect(state.draft).toBeNull();
    expect(state.saveError).toBe(false);
    expect(state.deleting).toBe(false);
    expect(state.deleteError).toBe(false);
    expect(state.fieldErrors).toEqual([]);
    expect(state.loadError).toBe(false);
    expect(state.loaded).toBe(false);
    expect(state.agentToolIds).toEqual([]);
    expect(state.guidanceDraft).toBeNull();
    expect(state.guidanceBaseline).toBeNull();
    expect(state.guidanceFieldErrors).toEqual([]);
    expect(state.guidanceLoadError).toBe(false);
    expect(state.publishing).toBe(false);
    expect(state.publishError).toBe(false);
    expect(state.pendingPublish).toBeNull();
  });
});

describe("loadAgents 装载合并", () => {
  it("在途本地占位项保留置顶,服务端不含的持久项不保留", async () => {
    const serverRow = { ...AGENT_VIEW, id: "agt-2", name: "服务端新行" };
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [serverRow] },
    });
    useAdminAgentsStore.setState({ agents: [AGENT_VIEW, LOCAL_AGENT_VIEW] });

    await useAdminAgentsStore.getState().loadAgents();

    expect(useAdminAgentsStore.getState().agents).toEqual([
      LOCAL_AGENT_VIEW,
      serverRow,
    ]);
  });

  it("本地占位项已被服务端收录则不重复保留", async () => {
    const persistedLocal = { ...AGENT_VIEW, id: "local-9", name: "服务端收录" };
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [persistedLocal] },
    });
    useAdminAgentsStore.setState({ agents: [AGENT_VIEW, LOCAL_AGENT_VIEW] });

    await useAdminAgentsStore.getState().loadAgents();

    expect(useAdminAgentsStore.getState().agents).toEqual([persistedLocal]);
  });

  it("本地占位项收录判定逐项精确匹配", async () => {
    const persistedLocal = { ...AGENT_VIEW, id: "local-9", name: "服务端收录" };
    const serverRow = { ...AGENT_VIEW, id: "agt-2", name: "服务端新行" };
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [persistedLocal, serverRow] },
    });
    useAdminAgentsStore.setState({ agents: [AGENT_VIEW, LOCAL_AGENT_VIEW] });

    await useAdminAgentsStore.getState().loadAgents();

    expect(useAdminAgentsStore.getState().agents).toEqual([
      persistedLocal,
      serverRow,
    ]);
  });

  it("选中项不在合并清单时草稿保持原样", async () => {
    const marker = { ...AGENT_VIEW, name: "草稿标记" };
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [AGENT_VIEW] },
    });
    useAdminAgentsStore.setState({ selectedId: "ghost", draft: marker });

    await useAdminAgentsStore.getState().loadAgents();

    expect(useAdminAgentsStore.getState().draft).toEqual(marker);
  });
});

describe("selectAgent 边界", () => {
  it("选中不存在的 id 无操作", () => {
    const marker = { ...AGENT_VIEW, name: "草稿标记" };
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: null,
      draft: marker,
    });

    useAdminAgentsStore.getState().selectAgent("ghost");

    const state = useAdminAgentsStore.getState();
    expect(state.selectedId).toBeNull();
    expect(state.draft).toEqual(marker);
  });

  it("多项清单选中非首位项", () => {
    useAdminAgentsStore.setState({ agents: [AGENT_VIEW, AGENT_VIEW_B] });

    useAdminAgentsStore.getState().selectAgent("agt-2");

    const state = useAdminAgentsStore.getState();
    expect(state.selectedId).toBe("agt-2");
    expect(state.draft?.name).toBe("示例 agent 乙");
  });
});

describe("createAgent 占位契约", () => {
  it("占位行与草稿字段契约:local- 前缀、未选模型、错误标记清零", () => {
    useAdminAgentsStore.setState({ saveError: true, fieldErrors: ["name"] });

    useAdminAgentsStore.getState().createAgent("新建 Agent");

    const state = useAdminAgentsStore.getState();
    expect(state.selectedId).toMatch(/^local-\d+$/);
    expect(state.agents[0]?.id).toMatch(/^local-\d+$/);
    expect(state.agents[0]).toEqual({
      id: state.agents[0]?.id,
      name: "新建 Agent",
      systemPrompt: "",
      createdAt: "",
      editable: true,
      chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      // 新建占位即未发布:保存前不出现在用户角色列表
      published: false,
    });
    expect(state.draft).toEqual({
      id: state.selectedId,
      name: "新建 Agent",
      systemPrompt: "",
      createdAt: "",
      editable: true,
      chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      modelConfigId: "",
      published: false,
    });
    expect(state.saveError).toBe(false);
    expect(state.fieldErrors).toEqual([]);
  });
});

describe("saveDraft 前置守卫", () => {
  it("有选中无草稿保存为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: null,
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("有草稿无选中保存为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({
      agents: [],
      selectedId: null,
      draft: { ...AGENT_VIEW, chatConfig: AGENT_CHAT_CONFIG_DEFAULTS },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("saveDraft 更新分支写回", () => {
  it("更新只写回选中项,载荷携带草稿全量,其余行不动", async () => {
    const updated = {
      ...AGENT_VIEW,
      name: "新名",
      systemPrompt: "新提示词",
      chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
    };
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: true, data: updated };
      }
      return { ok: true, data: [AGENT_VIEW, AGENT_VIEW_B] };
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW_B, AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...updated, id: "agt-1" },
    });

    await useAdminAgentsStore.getState().saveDraft();

    const state = useAdminAgentsStore.getState();
    expect(state.agents[0]).toEqual(AGENT_VIEW_B);
    expect(state.agents[1]).toEqual(updated);
    const patchCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PATCH",
    );
    expect(String(patchCall?.[0])).toBe("/api/admin/agents/agt-1");
    expect(JSON.parse(String(patchCall?.[1]?.body))).toMatchObject({
      name: "新名",
      systemPrompt: "新提示词",
      modelConfigId: "cfg-1",
    });
  });
});

describe("saveDraft 创建分支", () => {
  it("创建成功只替换占位行,其余行不动,草稿切持久 id", async () => {
    useAdminAgentsStore.getState().createAgent("新建 Agent");
    const localId = useAdminAgentsStore.getState().selectedId;
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW, ...useAdminAgentsStore.getState().agents],
      draft: {
        ...AGENT_VIEW,
        id: localId ?? "",
        name: "正式名",
        systemPrompt: "提示词",
        createdAt: "",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });
    stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: true, data: { id: "agt-new" } };
      }
      return { ok: true, data: [AGENT_VIEW] };
    });

    await useAdminAgentsStore.getState().saveDraft();

    const state = useAdminAgentsStore.getState();
    expect(state.agents[0]?.id).toBe("agt-1");
    expect(state.agents[1]?.id).toBe("agt-new");
    expect(state.draft?.id).toBe("agt-new");
    expect(state.draft?.name).toBe("正式名");
  });

  it("创建失败置 saveError 且占位行保持未持久", async () => {
    useAdminAgentsStore.getState().createAgent("新建 Agent");
    const localId = useAdminAgentsStore.getState().selectedId;
    useAdminAgentsStore.setState({
      draft: {
        ...AGENT_VIEW,
        id: localId ?? "",
        name: "正式名",
        systemPrompt: "提示词",
        createdAt: "",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });
    stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: false, error: API_ERROR.SAVE_FAILED };
      }
      return { ok: true, data: [] };
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useAdminAgentsStore.getState().saveError).toBe(true);
    expect(useAdminAgentsStore.getState().agents[0]?.id).toBe(localId);
  });

  it("未持久判定以 local- 前缀为准:持久 createdAt 的 local 行仍走创建", async () => {
    const persistedLocal = {
      ...AGENT_VIEW,
      id: "local-9",
      createdAt: "2026-12-01T10:00:00",
    };
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: true, data: { id: "agt-new" } };
      }
      return { ok: true, data: [persistedLocal] };
    });
    useAdminAgentsStore.setState({
      agents: [persistedLocal],
      selectedId: "local-9",
      draft: { ...persistedLocal },
    });

    await useAdminAgentsStore.getState().saveDraft();

    const methods = fetchMock.mock.calls.map(
      (call) => call[1]?.method ?? "GET",
    );
    expect(methods).toContain("POST");
    expect(methods).not.toContain("PATCH");
  });
  it("未持久判定含空 createdAt 行:非 local 前缀的空行仍走创建", async () => {
    const emptyRow = { ...AGENT_VIEW, createdAt: "" };
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: true, data: { id: "agt-new" } };
      }
      return { ok: true, data: [emptyRow] };
    });
    useAdminAgentsStore.setState({
      agents: [emptyRow],
      selectedId: "agt-1",
      draft: { ...emptyRow },
    });

    await useAdminAgentsStore.getState().saveDraft();

    const methods = fetchMock.mock.calls.map(
      (call) => call[1]?.method ?? "GET",
    );
    expect(methods).toContain("POST");
    expect(methods).not.toContain("PATCH");
  });
});

describe("discardDraft 边界", () => {
  it("多项清单还原非首位选中项", () => {
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW, AGENT_VIEW_B],
      selectedId: "agt-2",
      draft: {
        ...AGENT_VIEW_B,
        name: "改过",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    useAdminAgentsStore.getState().discardDraft();

    expect(useAdminAgentsStore.getState().draft?.name).toBe("示例 agent 乙");
  });

  it("无选中项放弃为空操作", () => {
    const marker = { ...AGENT_VIEW, name: "草稿标记" };
    useAdminAgentsStore.setState({
      agents: [],
      selectedId: null,
      draft: marker,
    });

    useAdminAgentsStore.getState().discardDraft();

    expect(useAdminAgentsStore.getState().draft).toEqual(marker);
  });
});

describe("deleteAgent 边界", () => {
  it("多项清单删除非首位选中项", async () => {
    const fetchMock = stubContractFetch({
      "DELETE /api/admin/agents/agt-2": { ok: true },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW, AGENT_VIEW_B],
      selectedId: "agt-2",
    });

    await useAdminAgentsStore.getState().deleteAgent();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/agents/agt-2",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(useAdminAgentsStore.getState().agents).toEqual([AGENT_VIEW]);
  });

  it("持久 local- 前缀行仍走纯本地移除不发请求", async () => {
    const persistedLocal = {
      ...AGENT_VIEW,
      id: "local-9",
      createdAt: "2026-12-01T10:00:00",
    };
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({
      agents: [persistedLocal],
      selectedId: "local-9",
    });

    const result = await useAdminAgentsStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminAgentsStore.getState().agents).toEqual([]);
    expect(useAdminAgentsStore.getState().selectedId).toBeNull();
  });

  it("占位删除只移除占位行并清进行中与失败标记", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({ deleting: true, deleteError: true });
    useAdminAgentsStore.getState().createAgent("新建 Agent");
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW, ...useAdminAgentsStore.getState().agents],
    });

    const result = await useAdminAgentsStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    const state = useAdminAgentsStore.getState();
    expect(state.agents).toEqual([AGENT_VIEW]);
    expect(state.selectedId).toBeNull();
    expect(state.deleting).toBe(false);
    expect(state.deleteError).toBe(false);
  });
  it("未持久判定含空 createdAt 行:非 local 前缀的空行仍纯本地移除", async () => {
    const emptyRow = { ...AGENT_VIEW, createdAt: "" };
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({
      agents: [emptyRow],
      selectedId: "agt-1",
    });

    const result = await useAdminAgentsStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminAgentsStore.getState().agents).toEqual([]);
  });
});

describe("saveDraft 工具集整组提交", () => {
  it("agent 更新保存成功后整组提交工具集", async () => {
    const updated = {
      ...AGENT_VIEW,
      name: "新名",
      systemPrompt: "新提示词",
      chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
    };
    const fetchMock = stubContractFetch({
      "PATCH /api/admin/agents/agt-1": { ok: true, data: updated },
      "PUT /api/admin/agents/agt-1/tools": { ok: true },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...updated, id: "agt-1" },
      agentToolIds: ["tool-1", "tool-2"],
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: updated });
    const putCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PUT",
    );
    expect(String(putCall?.[0])).toBe("/api/admin/agents/agt-1/tools");
    expect(JSON.parse(String(putCall?.[1]?.body))).toEqual({
      toolIds: ["tool-1", "tool-2"],
    });
    expect(useAdminAgentsStore.getState().saveError).toBe(false);
  });

  it("占位创建保存成功后工具集随持久 id 提交", async () => {
    useAdminAgentsStore.getState().createAgent("新建 Agent");
    const localId = useAdminAgentsStore.getState().selectedId;
    const fetchMock = stubContractFetch({
      "POST /api/admin/agents": { ok: true, data: { id: "agt-new" } },
      "PUT /api/admin/agents/agt-new/tools": { ok: true },
      "GET /api/admin/agents": { ok: true, data: [AGENT_VIEW] },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW, ...useAdminAgentsStore.getState().agents],
      draft: {
        ...AGENT_VIEW,
        id: localId ?? "",
        name: "正式名",
        systemPrompt: "提示词",
        createdAt: "",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
      agentToolIds: ["tool-1", "tool-2"],
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: { id: "agt-new" } });
    const putCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PUT",
    );
    expect(String(putCall?.[0])).toBe("/api/admin/agents/agt-new/tools");
    expect(JSON.parse(String(putCall?.[1]?.body))).toEqual({
      toolIds: ["tool-1", "tool-2"],
    });
    expect(localId).not.toBe("agt-new");
  });

  it("工具集提交失败置 saveError 但不掩盖 agent 保存结果", async () => {
    const updated = {
      ...AGENT_VIEW,
      name: "新名",
      chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
    };
    stubContractFetch({
      "PATCH /api/admin/agents/agt-1": { ok: true, data: updated },
      "PUT /api/admin/agents/agt-1/tools": {
        ok: false,
        error: AI_ERROR.TOOL_DISABLED,
      } as never,
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...updated, id: "agt-1" },
      agentToolIds: ["tool-1"],
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: updated });
    expect(useAdminAgentsStore.getState().saveError).toBe(true);
  });

  it("agent 保存失败不发工具集请求", async () => {
    const fetchMock = stubContractFetch({
      "PATCH /api/admin/agents/agt-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
      "PUT /api/admin/agents/agt-1/tools": { ok: true },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...AGENT_VIEW, chatConfig: AGENT_CHAT_CONFIG_DEFAULTS },
      agentToolIds: ["tool-1"],
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const putCalls = fetchMock.mock.calls.filter(
      (call) => (call[1]?.method ?? "GET") === "PUT",
    );
    expect(putCalls).toHaveLength(0);
    expect(useAdminAgentsStore.getState().saveError).toBe(true);
  });

  it("占位创建保存成功但工具集提交失败:置 saveError 不掩盖保存契约", async () => {
    useAdminAgentsStore.getState().createAgent("新建 Agent");
    const localId = useAdminAgentsStore.getState().selectedId;
    stubContractFetch({
      "POST /api/admin/agents": { ok: true, data: { id: "agt-new" } },
      "PUT /api/admin/agents/agt-new/tools": {
        ok: false,
        error: AI_ERROR.TOOL_DISABLED,
      } as never,
    });
    useAdminAgentsStore.setState({
      draft: {
        ...AGENT_VIEW,
        id: localId ?? "",
        name: "正式名",
        systemPrompt: "提示词",
        createdAt: "",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
      agentToolIds: ["tool-1"],
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: { id: "agt-new" } });
    expect(useAdminAgentsStore.getState().saveError).toBe(true);
  });
});

describe("发布域编排(AXY-26 骨架红靶,实现轨落地后转绿)", () => {
  it("requestPublish 置待变更态开风险弹窗并清失败标记", () => {
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      publishError: true,
    });

    useAdminAgentsStore.getState().requestPublish(true);

    expect(useAdminAgentsStore.getState().pendingPublish).toBe(true);
    expect(useAdminAgentsStore.getState().publishError).toBe(false);
  });

  it("requestPublish 未持久占位拦截不弹窗", () => {
    const placeholder = {
      ...AGENT_VIEW,
      id: "local-1",
      createdAt: "",
    };
    useAdminAgentsStore.setState({
      agents: [placeholder],
      selectedId: "local-1",
      draft: placeholder,
    });

    expect(() => useAdminAgentsStore.getState().requestPublish(true)).toThrow();

    expect(useAdminAgentsStore.getState().pendingPublish).toBeNull();
  });

  it("confirmPublish 提交发布(幂等)并写回清单行与草稿,收弹窗", async () => {
    stubContractFetch({
      // 写端点成功无载荷(统一接口契约)
      "PUT /api/admin/agents/agt-1/publish": { ok: true },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: AGENT_VIEW,
      pendingPublish: false,
    });

    const result = await useAdminAgentsStore.getState().confirmPublish();

    expect(result?.ok).toBe(true);
    expect(useAdminAgentsStore.getState().agents[0]?.published).toBe(false);
    expect(useAdminAgentsStore.getState().draft?.published).toBe(false);
    expect(useAdminAgentsStore.getState().pendingPublish).toBeNull();
    expect(useAdminAgentsStore.getState().publishing).toBe(false);
  });

  it("confirmPublish 失败置 publishError 留弹窗重试(BR-05)", async () => {
    stubContractFetch({
      "PUT /api/admin/agents/agt-1/publish": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: AGENT_VIEW,
      pendingPublish: false,
    });

    await useAdminAgentsStore.getState().confirmPublish();

    expect(useAdminAgentsStore.getState().publishError).toBe(true);
    expect(useAdminAgentsStore.getState().pendingPublish).toBe(false);
  });

  it("cancelPublish 收弹窗清失败标记,发布状态不变(AC-3)", () => {
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      pendingPublish: false,
      publishError: true,
    });

    useAdminAgentsStore.getState().cancelPublish();

    expect(useAdminAgentsStore.getState().pendingPublish).toBeNull();
    expect(useAdminAgentsStore.getState().publishError).toBe(false);
    expect(useAdminAgentsStore.getState().agents[0]?.published).toBe(true);
  });
});

// ── agent 工具集绑定段(随 agent 配置持有层归位) ──

describe("loadAgentTools 装载编排", () => {
  it("agent 当前工具集写入复选选中态", async () => {
    stubContractFetch({
      "GET /api/admin/agents/agt-1/tools": {
        ok: true,
        data: { toolIds: ["tool-1", "tool-2"] },
      },
    });

    const result = await useAdminAgentsStore.getState().loadAgentTools("agt-1");

    expect(result).toEqual({
      ok: true,
      data: { toolIds: ["tool-1", "tool-2"] },
    });
    expect(useAdminAgentsStore.getState().agentToolIds).toEqual([
      "tool-1",
      "tool-2",
    ]);
  });
});

describe("persistAgentTools 整组替换编排", () => {
  it("PUT 携带整组 toolIds,成功载荷无 data", async () => {
    const fetchMock = stubContractFetch({
      "PUT /api/admin/agents/agt-1/tools": { ok: true },
    });
    useAdminAgentsStore.setState({ agentToolIds: ["tool-1", "tool-2"] });

    const result = await useAdminAgentsStore
      .getState()
      .persistAgentTools("agt-1");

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
    useAdminAgentsStore.setState({ agentToolIds: ["tool-1"] });

    const result = await useAdminAgentsStore
      .getState()
      .persistAgentTools("agt-1");

    expect(result).toEqual({ ok: false, error: AI_ERROR.TOOL_DISABLED });
  });
});

describe("loadAgentTools 装载编排", () => {
  it("失败契约结果透传且不动复选选中态", async () => {
    stubContractFetch({
      "GET /api/admin/agents/agt-1/tools": {
        ok: false,
        error: API_ERROR.LOAD_FAILED,
      },
    });
    useAdminAgentsStore.setState({ agentToolIds: ["tool-9"] });

    const result = await useAdminAgentsStore.getState().loadAgentTools("agt-1");

    expect(result).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useAdminAgentsStore.getState().agentToolIds).toEqual(["tool-9"]);
  });
});

describe("toggleAgentTool 勾选与取消", () => {
  it("勾选追加工具 id", () => {
    useAdminAgentsStore.setState({ agentToolIds: ["tool-1"] });

    useAdminAgentsStore.getState().toggleAgentTool("tool-2", true);

    expect(useAdminAgentsStore.getState().agentToolIds).toEqual([
      "tool-1",
      "tool-2",
    ]);
  });

  it("取消勾选移除对应工具 id", () => {
    useAdminAgentsStore.setState({ agentToolIds: ["tool-1", "tool-2"] });

    useAdminAgentsStore.getState().toggleAgentTool("tool-1", false);

    expect(useAdminAgentsStore.getState().agentToolIds).toEqual(["tool-2"]);
  });
});

/**
 * admin store 测试:fetch 全桩(vi.stubGlobal),断言管理面板编排——清单
 * 装载与竞态丢弃、选中草稿还原(chatConfig 默认填充)、占位创建置顶、
 * 保存创建/更新双分支、失败置位与放弃还原;面板呈现不归本 store。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR } from "@/share/ai/error";
import { API_ERROR, type ApiResult } from "@/config/error";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import { useAdminStore } from "@/stores/admin";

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
  useAdminStore.setState(useAdminStore.getInitialState(), true);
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

const MODEL_CONFIG_VIEW = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  credentialId: "cred-1",
  baseUrl: null,
  createdAt: "2026-12-07T10:00:00",
  updatedAt: "2026-12-07T10:00:00",
};

describe("loadAgents 装载编排", () => {
  it("清单写入与 loaded 落定,选中项草稿同步还原并补全配置默认", async () => {
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [AGENT_VIEW] },
    });
    useAdminStore.setState({ selectedId: "agt-1" });

    const result = await useAdminStore.getState().loadAgents();

    expect(result).toEqual({ ok: true, data: [AGENT_VIEW] });
    const state = useAdminStore.getState();
    expect(state.agents).toEqual([AGENT_VIEW]);
    expect(state.loaded).toBe(true);
    expect(state.draft?.name).toBe(AGENT_VIEW.name);
    expect(state.draft?.chatConfig).toEqual(AGENT_CHAT_CONFIG_DEFAULTS);
  });

  it("失败契约结果透传,loaded 落定", async () => {
    stubContractFetch({
      "/api/admin/agents": { ok: false, error: API_ERROR.LOAD_FAILED },
    });

    const result = await useAdminStore.getState().loadAgents();

    expect(result).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(useAdminStore.getState().loaded).toBe(true);
    expect(useAdminStore.getState().agents).toEqual([]);
  });

  it("装载失败置 loadError,成功装载清错误标记", async () => {
    stubContractFetch({
      "/api/admin/agents": { ok: false, error: API_ERROR.LOAD_FAILED },
    });
    await useAdminStore.getState().loadAgents();
    expect(useAdminStore.getState().loadError).toBe(true);

    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [AGENT_VIEW] },
    });
    await useAdminStore.getState().loadAgents();
    expect(useAdminStore.getState().loadError).toBe(false);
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

    const first = useAdminStore.getState().loadAgents();
    const second = useAdminStore.getState().loadAgents();
    releaseFirst();
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult).toBeNull();
    expect(secondResult).toEqual({ ok: true, data: [AGENT_VIEW] });
    expect(useAdminStore.getState().agents).toEqual([AGENT_VIEW]);
  });
});

describe("选中与占位创建", () => {
  it("selectAgent 置选中并以原值还原草稿(chatConfig 缺失补默认)", () => {
    useAdminStore.setState({ agents: [AGENT_VIEW], draft: null });

    useAdminStore.getState().selectAgent("agt-1");

    const state = useAdminStore.getState();
    expect(state.selectedId).toBe("agt-1");
    expect(state.draft?.name).toBe(AGENT_VIEW.name);
    expect(state.draft?.systemPrompt).toBe(AGENT_VIEW.systemPrompt);
    expect(state.draft?.chatConfig).toEqual(AGENT_CHAT_CONFIG_DEFAULTS);
    expect(state.saveError).toBe(false);
    expect(state.fieldErrors).toEqual([]);
  });

  it("createAgent 占位项置顶并选中,草稿按框架默认值预填", () => {
    useAdminStore.setState({ agents: [AGENT_VIEW] });

    useAdminStore.getState().createAgent("新建 Agent");

    const state = useAdminStore.getState();
    expect(state.agents).toHaveLength(2);
    expect(state.agents[0]?.name).toBe("新建 Agent");
    expect(state.agents[0]?.createdAt).toBe("");
    expect(state.selectedId).toBe(state.agents[0]?.id);
    expect(state.draft?.name).toBe("新建 Agent");
    expect(state.draft?.systemPrompt).toBe("");
    expect(state.draft?.chatConfig).toEqual(AGENT_CHAT_CONFIG_DEFAULTS);
  });

  it("setDraft 整对象写回并清字段错误", () => {
    useAdminStore.setState({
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
    useAdminStore.getState().setDraft(next);

    const state = useAdminStore.getState();
    expect(state.draft?.systemPrompt).toBe("改过");
    expect(state.fieldErrors).toEqual([]);
  });
});

describe("saveDraft 双分支", () => {
  it("未持久项走创建:回执换持久 id 后重载清单", async () => {
    useAdminStore.getState().createAgent("新建 Agent");
    const localId = useAdminStore.getState().selectedId;
    const fetchMock = stubContractFetch({}, (url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: true, data: { id: "agt-new" } };
      }
      return { ok: true, data: [AGENT_VIEW] };
    });
    useAdminStore.setState({
      draft: {
        ...AGENT_VIEW,
        id: localId ?? "",
        name: "正式名",
        systemPrompt: "提示词",
        createdAt: "",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: { id: "agt-new" } });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/agents",
      expect.objectContaining({ method: "POST" }),
    );
    expect(useAdminStore.getState().selectedId).toBe("agt-new");
    expect(useAdminStore.getState().saveError).toBe(false);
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
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...updated, id: "agt-1" },
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: updated });
    const state = useAdminStore.getState();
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
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: {
        ...AGENT_VIEW,
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useAdminStore.getState().saveError).toBe(true);
  });

  it("无选中项或无草稿保存为空操作(返回 null)", async () => {
    const fetchMock = stubContractFetch({});

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("空名保存前置拦截:不发请求置字段错误,输入变化即清除", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: {
        ...AGENT_VIEW,
        name: "   ",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminStore.getState().fieldErrors).toContain("name");

    useAdminStore.getState().setDraft({
      ...AGENT_VIEW,
      name: "正式名",
      chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
    });
    expect(useAdminStore.getState().fieldErrors).toEqual([]);
  });

  it("校验镜像不过逐字段拦截:比例越界与交叉约束不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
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

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminStore.getState().fieldErrors).toContain("triggerRatio");
    expect(useAdminStore.getState().fieldErrors).toContain("reserveRatio");
  });

  it("交叉约束拦截:开启借用缺展示文案不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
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

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminStore.getState().fieldErrors).toContain("inviteDescription");
  });
});

describe("discardDraft 放弃还原", () => {
  it("草稿还原为选中项全量原值并清错误标记", () => {
    useAdminStore.setState({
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

    useAdminStore.getState().discardDraft();

    const state = useAdminStore.getState();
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
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...AGENT_VIEW, chatConfig: AGENT_CHAT_CONFIG_DEFAULTS },
    });

    const result = await useAdminStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/agents/agt-1",
      expect.objectContaining({ method: "DELETE" }),
    );
    const state = useAdminStore.getState();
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
    useAdminStore.setState({ agents: [AGENT_VIEW], selectedId: "agt-1" });

    const result = await useAdminStore.getState().deleteAgent();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const state = useAdminStore.getState();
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
    useAdminStore.setState({ agents: [AGENT_VIEW], selectedId: "agt-1" });

    const pending = useAdminStore.getState().deleteAgent();
    expect(useAdminStore.getState().deleting).toBe(true);
    expect(useAdminStore.getState().deleteError).toBe(false);
    release();
    await pending;

    expect(useAdminStore.getState().deleting).toBe(false);
  });

  it("未持久占位项删除:纯本地移除不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.getState().createAgent("新建 Agent");

    const result = await useAdminStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    const state = useAdminStore.getState();
    expect(state.agents).toEqual([]);
    expect(state.selectedId).toBeNull();
  });

  it("无选中项删除为空操作(返回 null 且不发请求)", async () => {
    const fetchMock = stubContractFetch({});

    const result = await useAdminStore.getState().deleteAgent();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("loadModelConfigs 装载编排", () => {
  it("清单写入模型配置状态,失败置 modelConfigsLoadError", async () => {
    stubContractFetch({
      "/api/admin/model-configs": { ok: true, data: [MODEL_CONFIG_VIEW] },
    });

    const result = await useAdminStore.getState().loadModelConfigs();

    expect(result).toEqual({ ok: true, data: [MODEL_CONFIG_VIEW] });
    expect(useAdminStore.getState().modelConfigs).toEqual([MODEL_CONFIG_VIEW]);
    expect(useAdminStore.getState().modelConfigsLoadError).toBe(false);

    stubContractFetch({
      "/api/admin/model-configs": { ok: false, error: API_ERROR.LOAD_FAILED },
    });
    await useAdminStore.getState().loadModelConfigs();
    expect(useAdminStore.getState().modelConfigsLoadError).toBe(true);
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
      return contractBody({ ok: true, data: [MODEL_CONFIG_VIEW] });
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = useAdminStore.getState().loadModelConfigs();
    const second = useAdminStore.getState().loadModelConfigs();
    releaseFirst();
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult).toBeNull();
    expect(secondResult).toEqual({ ok: true, data: [MODEL_CONFIG_VIEW] });
    expect(useAdminStore.getState().modelConfigs).toEqual([MODEL_CONFIG_VIEW]);
  });
});

describe("saveDraft 模型绑定门", () => {
  it("未选模型拦截:fieldErrors 含 modelConfigId 且不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.getState().createAgent("新建 Agent");
    useAdminStore.setState({
      draft: {
        ...useAdminStore.getState().draft!,
        name: "正式名",
        systemPrompt: "提示词",
        modelConfigId: "",
      },
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminStore.getState().fieldErrors).toContain("modelConfigId");
  });

  it("已选模型:创建载荷携带 modelConfigId", async () => {
    useAdminStore.getState().createAgent("新建 Agent");
    const localId = useAdminStore.getState().selectedId;
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: true, data: { id: "agt-new" } };
      }
      return { ok: true, data: [AGENT_VIEW] };
    });
    useAdminStore.setState({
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

    await useAdminStore.getState().saveDraft();

    const postCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "POST",
    );
    expect(JSON.parse(String(postCall?.[1]?.body))).toMatchObject({
      modelConfigId: "cfg-1",
    });
  });
});

const MODEL_VIEW_A = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  credentialId: "cred-1",
  baseUrl: null,
  createdAt: "2026-12-07T10:00:00",
  updatedAt: "2026-12-07T10:00:00",
};

describe("模型配置编辑切片", () => {
  it("selectModelConfig 以全量值还原草稿,apiKey 恒空", () => {
    useAdminStore.setState({ modelConfigs: [MODEL_VIEW_A] });

    useAdminStore.getState().selectModelConfig("cfg-1");

    const state = useAdminStore.getState();
    expect(state.selectedModelConfigId).toBe("cfg-1");
    expect(state.modelConfigDraft).toEqual({
      id: "cfg-1",
      name: "deepseek-主力",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      apiKey: "",
      baseUrl: "",
    });
  });

  it("创建占位项:apiKey 新建必填,拦截不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.getState().createModelConfig("新建模型配置");
    useAdminStore.setState({
      modelConfigDraft: {
        ...useAdminStore.getState().modelConfigDraft!,
        apiKey: "",
      },
    });

    const result = await useAdminStore.getState().saveModelConfigDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminStore.getState().modelConfigFieldErrors).toContain("apiKey");
  });

  it("新建保存走创建端点并重载清单", async () => {
    useAdminStore.getState().createModelConfig("新建模型配置");
    useAdminStore.setState({
      modelConfigDraft: {
        ...useAdminStore.getState().modelConfigDraft!,
        name: "deepseek-新",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "sk-new",
      },
    });
    let posts = 0;
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        posts += 1;
        return { ok: true, data: MODEL_VIEW_A };
      }
      return { ok: true, data: [MODEL_VIEW_A] };
    });

    const result = await useAdminStore.getState().saveModelConfigDraft();

    expect(result).toEqual({ ok: true, data: MODEL_VIEW_A });
    expect(posts).toBe(1);
    // 选中切持久 id,草稿以回执视图还原(apiKey 恒空,baseUrl 空值归零)
    expect(useAdminStore.getState().selectedModelConfigId).toBe("cfg-1");
    expect(useAdminStore.getState().modelConfigDraft?.apiKey).toBe("");
    expect(useAdminStore.getState().modelConfigDraft?.baseUrl).toBe("");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("更新保存 apiKey 留空提交,空 baseUrl 不携带", async () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: {
        id: "cfg-1",
        name: "deepseek-改",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "",
        baseUrl: "",
      },
    });
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: true, data: MODEL_VIEW_A };
      }
      return { ok: true, data: [MODEL_VIEW_A] };
    });

    await useAdminStore.getState().saveModelConfigDraft();

    const patchCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PATCH",
    );
    expect(String(patchCall?.[0])).toBe("/api/admin/model-configs/cfg-1");
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({
      name: "deepseek-改",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      apiKey: "",
    });
  });

  it("删除被绑定配置置 blocked 标记且清单保留", async () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
    });
    stubContractFetch({
      "DELETE /api/admin/model-configs/cfg-1": {
        ok: false,
        error: "AI_MODEL_CONFIG_IN_USE",
      },
    } as never);

    await useAdminStore.getState().deleteModelConfig();

    const state = useAdminStore.getState();
    expect(state.modelConfigDeleteBlocked).toBe(true);
    expect(state.modelConfigDeleteError).toBe(true);
    expect(state.modelConfigs).toEqual([MODEL_VIEW_A]);
  });

  it("删除成功清清单项与选中", async () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
    });
    stubContractFetch({
      "DELETE /api/admin/model-configs/cfg-1": { ok: true },
    });

    await useAdminStore.getState().deleteModelConfig();

    const state = useAdminStore.getState();
    expect(state.modelConfigs).toEqual([]);
    expect(state.selectedModelConfigId).toBeNull();
    expect(state.modelConfigDeleteBlocked).toBe(false);
  });

  it("放弃草稿还原选中项全量原值", () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: {
        id: "cfg-1",
        name: "改过",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "",
        baseUrl: "",
      },
    });

    useAdminStore.getState().discardModelConfigDraft();

    expect(useAdminStore.getState().modelConfigDraft?.name).toBe(
      "deepseek-主力",
    );
  });
});

describe("store 初始状态", () => {
  it("初始状态各失败与进行中标记干净、集合为空、选中为空", () => {
    const state = useAdminStore.getInitialState();
    expect(state.agents).toEqual([]);
    expect(state.selectedId).toBeNull();
    expect(state.draft).toBeNull();
    expect(state.saveError).toBe(false);
    expect(state.deleting).toBe(false);
    expect(state.deleteError).toBe(false);
    expect(state.fieldErrors).toEqual([]);
    expect(state.loadError).toBe(false);
    expect(state.loaded).toBe(false);
    expect(state.modelConfigs).toEqual([]);
    expect(state.modelConfigsLoadError).toBe(false);
    expect(state.selectedModelConfigId).toBeNull();
    expect(state.modelConfigDraft).toBeNull();
    expect(state.modelConfigSaveError).toBe(false);
    expect(state.modelConfigDeleting).toBe(false);
    expect(state.modelConfigDeleteError).toBe(false);
    expect(state.modelConfigDeleteBlocked).toBe(false);
    expect(state.modelConfigFieldErrors).toEqual([]);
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

describe("loadAgents 装载合并", () => {
  it("在途本地占位项保留置顶,服务端不含的持久项不保留", async () => {
    const serverRow = { ...AGENT_VIEW, id: "agt-2", name: "服务端新行" };
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [serverRow] },
    });
    useAdminStore.setState({ agents: [AGENT_VIEW, LOCAL_AGENT_VIEW] });

    await useAdminStore.getState().loadAgents();

    expect(useAdminStore.getState().agents).toEqual([
      LOCAL_AGENT_VIEW,
      serverRow,
    ]);
  });

  it("本地占位项已被服务端收录则不重复保留", async () => {
    const persistedLocal = { ...AGENT_VIEW, id: "local-9", name: "服务端收录" };
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [persistedLocal] },
    });
    useAdminStore.setState({ agents: [AGENT_VIEW, LOCAL_AGENT_VIEW] });

    await useAdminStore.getState().loadAgents();

    expect(useAdminStore.getState().agents).toEqual([persistedLocal]);
  });

  it("本地占位项收录判定逐项精确匹配", async () => {
    const persistedLocal = { ...AGENT_VIEW, id: "local-9", name: "服务端收录" };
    const serverRow = { ...AGENT_VIEW, id: "agt-2", name: "服务端新行" };
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [persistedLocal, serverRow] },
    });
    useAdminStore.setState({ agents: [AGENT_VIEW, LOCAL_AGENT_VIEW] });

    await useAdminStore.getState().loadAgents();

    expect(useAdminStore.getState().agents).toEqual([
      persistedLocal,
      serverRow,
    ]);
  });

  it("选中项不在合并清单时草稿保持原样", async () => {
    const marker = { ...AGENT_VIEW, name: "草稿标记" };
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [AGENT_VIEW] },
    });
    useAdminStore.setState({ selectedId: "ghost", draft: marker });

    await useAdminStore.getState().loadAgents();

    expect(useAdminStore.getState().draft).toEqual(marker);
  });
});

describe("selectAgent 边界", () => {
  it("选中不存在的 id 无操作", () => {
    const marker = { ...AGENT_VIEW, name: "草稿标记" };
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: null,
      draft: marker,
    });

    useAdminStore.getState().selectAgent("ghost");

    const state = useAdminStore.getState();
    expect(state.selectedId).toBeNull();
    expect(state.draft).toEqual(marker);
  });

  it("多项清单选中非首位项", () => {
    useAdminStore.setState({ agents: [AGENT_VIEW, AGENT_VIEW_B] });

    useAdminStore.getState().selectAgent("agt-2");

    const state = useAdminStore.getState();
    expect(state.selectedId).toBe("agt-2");
    expect(state.draft?.name).toBe("示例 agent 乙");
  });
});

describe("createAgent 占位契约", () => {
  it("占位行与草稿字段契约:local- 前缀、未选模型、错误标记清零", () => {
    useAdminStore.setState({ saveError: true, fieldErrors: ["name"] });

    useAdminStore.getState().createAgent("新建 Agent");

    const state = useAdminStore.getState();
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
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: null,
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("有草稿无选中保存为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
      agents: [],
      selectedId: null,
      draft: { ...AGENT_VIEW, chatConfig: AGENT_CHAT_CONFIG_DEFAULTS },
    });

    const result = await useAdminStore.getState().saveDraft();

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
    useAdminStore.setState({
      agents: [AGENT_VIEW_B, AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...updated, id: "agt-1" },
    });

    await useAdminStore.getState().saveDraft();

    const state = useAdminStore.getState();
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
    useAdminStore.getState().createAgent("新建 Agent");
    const localId = useAdminStore.getState().selectedId;
    useAdminStore.setState({
      agents: [AGENT_VIEW, ...useAdminStore.getState().agents],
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

    await useAdminStore.getState().saveDraft();

    const state = useAdminStore.getState();
    expect(state.agents[0]?.id).toBe("agt-1");
    expect(state.agents[1]?.id).toBe("agt-new");
    expect(state.draft?.id).toBe("agt-new");
    expect(state.draft?.name).toBe("正式名");
  });

  it("创建失败置 saveError 且占位行保持未持久", async () => {
    useAdminStore.getState().createAgent("新建 Agent");
    const localId = useAdminStore.getState().selectedId;
    useAdminStore.setState({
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

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useAdminStore.getState().saveError).toBe(true);
    expect(useAdminStore.getState().agents[0]?.id).toBe(localId);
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
    useAdminStore.setState({
      agents: [persistedLocal],
      selectedId: "local-9",
      draft: { ...persistedLocal },
    });

    await useAdminStore.getState().saveDraft();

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
    useAdminStore.setState({
      agents: [emptyRow],
      selectedId: "agt-1",
      draft: { ...emptyRow },
    });

    await useAdminStore.getState().saveDraft();

    const methods = fetchMock.mock.calls.map(
      (call) => call[1]?.method ?? "GET",
    );
    expect(methods).toContain("POST");
    expect(methods).not.toContain("PATCH");
  });
});

describe("discardDraft 边界", () => {
  it("多项清单还原非首位选中项", () => {
    useAdminStore.setState({
      agents: [AGENT_VIEW, AGENT_VIEW_B],
      selectedId: "agt-2",
      draft: {
        ...AGENT_VIEW_B,
        name: "改过",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    useAdminStore.getState().discardDraft();

    expect(useAdminStore.getState().draft?.name).toBe("示例 agent 乙");
  });

  it("无选中项放弃为空操作", () => {
    const marker = { ...AGENT_VIEW, name: "草稿标记" };
    useAdminStore.setState({ agents: [], selectedId: null, draft: marker });

    useAdminStore.getState().discardDraft();

    expect(useAdminStore.getState().draft).toEqual(marker);
  });
});

describe("deleteAgent 边界", () => {
  it("多项清单删除非首位选中项", async () => {
    const fetchMock = stubContractFetch({
      "DELETE /api/admin/agents/agt-2": { ok: true },
    });
    useAdminStore.setState({
      agents: [AGENT_VIEW, AGENT_VIEW_B],
      selectedId: "agt-2",
    });

    await useAdminStore.getState().deleteAgent();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/agents/agt-2",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(useAdminStore.getState().agents).toEqual([AGENT_VIEW]);
  });

  it("持久 local- 前缀行仍走纯本地移除不发请求", async () => {
    const persistedLocal = {
      ...AGENT_VIEW,
      id: "local-9",
      createdAt: "2026-12-01T10:00:00",
    };
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
      agents: [persistedLocal],
      selectedId: "local-9",
    });

    const result = await useAdminStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminStore.getState().agents).toEqual([]);
    expect(useAdminStore.getState().selectedId).toBeNull();
  });

  it("占位删除只移除占位行并清进行中与失败标记", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({ deleting: true, deleteError: true });
    useAdminStore.getState().createAgent("新建 Agent");
    useAdminStore.setState({
      agents: [AGENT_VIEW, ...useAdminStore.getState().agents],
    });

    const result = await useAdminStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    const state = useAdminStore.getState();
    expect(state.agents).toEqual([AGENT_VIEW]);
    expect(state.selectedId).toBeNull();
    expect(state.deleting).toBe(false);
    expect(state.deleteError).toBe(false);
  });
  it("未持久判定含空 createdAt 行:非 local 前缀的空行仍纯本地移除", async () => {
    const emptyRow = { ...AGENT_VIEW, createdAt: "" };
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
      agents: [emptyRow],
      selectedId: "agt-1",
    });

    const result = await useAdminStore.getState().deleteAgent();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminStore.getState().agents).toEqual([]);
  });
});

const MODEL_VIEW_B = { ...MODEL_VIEW_A, id: "cfg-2", name: "备用配置" };

const MODEL_DRAFT_B = {
  id: "cfg-2",
  name: "备用配置",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  apiKey: "",
  baseUrl: "",
};

describe("selectModelConfig 边界", () => {
  it("选中不存在的配置无操作", () => {
    const marker = {
      id: "cfg-x",
      name: "草稿标记",
      providerType: "p",
      model: "m",
      apiKey: "k",
      baseUrl: "b",
    };
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: null,
      modelConfigDraft: marker,
    });

    useAdminStore.getState().selectModelConfig("ghost");

    const state = useAdminStore.getState();
    expect(state.selectedModelConfigId).toBeNull();
    expect(state.modelConfigDraft).toEqual(marker);
  });

  it("多项清单选中非首位项并还原其全量值", () => {
    useAdminStore.setState({ modelConfigs: [MODEL_VIEW_A, MODEL_VIEW_B] });

    useAdminStore.getState().selectModelConfig("cfg-2");

    const state = useAdminStore.getState();
    expect(state.selectedModelConfigId).toBe("cfg-2");
    expect(state.modelConfigDraft).toEqual({
      id: "cfg-2",
      name: "备用配置",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      apiKey: "",
      baseUrl: "",
    });
  });

  it("选中还原草稿时清保存失败与字段错误标记", () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      modelConfigSaveError: true,
      modelConfigFieldErrors: ["name"],
    });

    useAdminStore.getState().selectModelConfig("cfg-1");

    const state = useAdminStore.getState();
    expect(state.modelConfigSaveError).toBe(false);
    expect(state.modelConfigFieldErrors).toEqual([]);
  });
});

describe("createModelConfig 占位契约", () => {
  it("占位草稿字段契约:model-local- 前缀、密钥空、错误标记清零", () => {
    useAdminStore.setState({
      modelConfigSaveError: true,
      modelConfigFieldErrors: ["name"],
    });

    useAdminStore.getState().createModelConfig("新建模型配置");

    const state = useAdminStore.getState();
    expect(state.selectedModelConfigId).toMatch(/^model-local-\d+$/);
    expect(state.modelConfigDraft).toEqual({
      id: state.selectedModelConfigId,
      name: "新建模型配置",
      providerType: "",
      model: "",
      apiKey: "",
      baseUrl: "",
    });
    expect(state.modelConfigSaveError).toBe(false);
    expect(state.modelConfigFieldErrors).toEqual([]);
  });
});

describe("setModelConfigDraft 写回", () => {
  it("整对象写回草稿并清字段错误", () => {
    const next = {
      id: "cfg-1",
      name: "改过",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      apiKey: "",
      baseUrl: "",
    };
    useAdminStore.setState({ modelConfigFieldErrors: ["name"] });

    useAdminStore.getState().setModelConfigDraft(next);

    const state = useAdminStore.getState();
    expect(state.modelConfigDraft).toEqual(next);
    expect(state.modelConfigFieldErrors).toEqual([]);
  });
});

describe("saveModelConfigDraft 守卫与分支", () => {
  it("无选中配置保存为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
      selectedModelConfigId: null,
      modelConfigDraft: { ...MODEL_DRAFT_B },
    });

    const result = await useAdminStore.getState().saveModelConfigDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminStore.getState().modelConfigFieldErrors).toEqual([]);
  });

  it("有选中无草稿保存为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: null,
    });

    const result = await useAdminStore.getState().saveModelConfigDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("多项清单更新非首位项:PATCH 指向选中项", async () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A, MODEL_VIEW_B],
      selectedModelConfigId: "cfg-2",
      modelConfigDraft: { ...MODEL_DRAFT_B, name: "备用改" },
    });
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: true, data: MODEL_VIEW_B };
      }
      return { ok: true, data: [MODEL_VIEW_A, MODEL_VIEW_B] };
    });

    await useAdminStore.getState().saveModelConfigDraft();

    const patchCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PATCH",
    );
    expect(String(patchCall?.[0])).toBe("/api/admin/model-configs/cfg-2");
  });

  it("非空 baseUrl 提交携带原值", async () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: {
        id: "cfg-1",
        name: "主力改",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "",
        baseUrl: "https://api.x.com",
      },
    });
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: true, data: MODEL_VIEW_A };
      }
      return { ok: true, data: [MODEL_VIEW_A] };
    });

    await useAdminStore.getState().saveModelConfigDraft();

    const patchCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PATCH",
    );
    expect(JSON.parse(String(patchCall?.[1]?.body))).toMatchObject({
      baseUrl: "https://api.x.com",
    });
  });

  it("新建保存失败置 modelConfigSaveError 且契约结果透传", async () => {
    useAdminStore.getState().createModelConfig("新建模型配置");
    useAdminStore.setState({
      modelConfigDraft: {
        ...useAdminStore.getState().modelConfigDraft!,
        name: "新配置",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "sk-new",
      },
    });
    stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: false, error: API_ERROR.SAVE_FAILED };
      }
      return { ok: true, data: [] };
    });

    const result = await useAdminStore.getState().saveModelConfigDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useAdminStore.getState().modelConfigSaveError).toBe(true);
  });

  it("更新保存失败置 modelConfigSaveError 且契约结果透传", async () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: { ...MODEL_DRAFT_B, id: "cfg-1", name: "主力改" },
    });
    stubContractFetch({
      "PATCH /api/admin/model-configs/cfg-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });

    const result = await useAdminStore.getState().saveModelConfigDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useAdminStore.getState().modelConfigSaveError).toBe(true);
  });

  it("更新保存成功清保存失败标记", async () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: { ...MODEL_DRAFT_B, id: "cfg-1", name: "主力改" },
      modelConfigSaveError: true,
    });
    stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: true, data: MODEL_VIEW_A };
      }
      return { ok: true, data: [MODEL_VIEW_A] };
    });

    await useAdminStore.getState().saveModelConfigDraft();

    expect(useAdminStore.getState().modelConfigSaveError).toBe(false);
  });

  it("新建保存成功以回执还原草稿含非空 baseUrl,并清失败标记", async () => {
    useAdminStore.setState({
      modelConfigSaveError: true,
      modelConfigFieldErrors: ["name"],
    });
    useAdminStore.getState().createModelConfig("新建模型配置");
    useAdminStore.setState({
      modelConfigDraft: {
        ...useAdminStore.getState().modelConfigDraft!,
        name: "新配置",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "sk-new",
        baseUrl: "https://api.x.com",
      },
    });
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return {
          ok: true,
          data: { ...MODEL_VIEW_A, baseUrl: "https://api.x.com" },
        };
      }
      return { ok: true, data: [MODEL_VIEW_A] };
    });

    await useAdminStore.getState().saveModelConfigDraft();

    const state = useAdminStore.getState();
    expect(state.modelConfigSaveError).toBe(false);
    expect(state.modelConfigFieldErrors).toEqual([]);
    expect(state.modelConfigDraft).toEqual({
      id: "cfg-1",
      name: "deepseek-主力",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      apiKey: "",
      baseUrl: "https://api.x.com",
    });
    const postCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "POST",
    );
    expect(JSON.parse(String(postCall?.[1]?.body))).toMatchObject({
      baseUrl: "https://api.x.com",
    });
  });

  it("选中项不在清单时按新建门校验(密钥必填),不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "ghost",
      modelConfigDraft: {
        id: "ghost",
        name: "主力改",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "",
        baseUrl: "",
      },
    });

    const result = await useAdminStore.getState().saveModelConfigDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminStore.getState().modelConfigFieldErrors).toContain("apiKey");
  });

  it("local- 前缀且有服务端行的配置仍按新建提交", async () => {
    const persistedLocal = { ...MODEL_VIEW_A, id: "model-local-9" };
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: true, data: MODEL_VIEW_A };
      }
      return { ok: true, data: [persistedLocal] };
    });
    useAdminStore.setState({
      modelConfigs: [persistedLocal],
      selectedModelConfigId: "model-local-9",
      modelConfigDraft: {
        id: "model-local-9",
        name: "主力改",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "sk-new",
        baseUrl: "",
      },
    });

    await useAdminStore.getState().saveModelConfigDraft();

    const methods = fetchMock.mock.calls.map(
      (call) => call[1]?.method ?? "GET",
    );
    expect(methods).toContain("POST");
    expect(methods).not.toContain("PATCH");
  });
});

describe("deleteModelConfig 边界", () => {
  it("未持久占位删除:纯本地移除不发请求并清标记", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
      modelConfigs: [{ ...MODEL_VIEW_A, id: "model-local-9" }],
      selectedModelConfigId: "model-local-9",
    });

    const result = await useAdminStore.getState().deleteModelConfig();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    const state = useAdminStore.getState();
    expect(state.selectedModelConfigId).toBeNull();
    expect(state.modelConfigDraft).toBeNull();
    expect(state.modelConfigDeleting).toBe(false);
  });

  it("无选中配置删除为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});

    const result = await useAdminStore.getState().deleteModelConfig();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("选中项不在清单或未选中时删除为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "ghost",
    });

    expect(await useAdminStore.getState().deleteModelConfig()).toBeNull();

    useAdminStore.setState({ selectedModelConfigId: null });

    expect(await useAdminStore.getState().deleteModelConfig()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("多项清单删除非首位项:DELETE 指向选中项", async () => {
    const fetchMock = stubContractFetch({
      "DELETE /api/admin/model-configs/cfg-2": { ok: true },
    });
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A, MODEL_VIEW_B],
      selectedModelConfigId: "cfg-2",
    });

    await useAdminStore.getState().deleteModelConfig();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/model-configs/cfg-2",
      expect.objectContaining({ method: "DELETE" }),
    );
    const state = useAdminStore.getState();
    expect(state.modelConfigs).toEqual([MODEL_VIEW_A]);
    expect(state.modelConfigDeleting).toBe(false);
    expect(state.modelConfigDeleteError).toBe(false);
  });

  it("请求未决期间 modelConfigDeleting 置位,落定后清除", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn(async () => {
      await gate;
      return contractBody({ ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDeleteError: true,
      modelConfigDeleteBlocked: true,
    });

    const pending = useAdminStore.getState().deleteModelConfig();
    expect(useAdminStore.getState().modelConfigDeleting).toBe(true);
    expect(useAdminStore.getState().modelConfigDeleteError).toBe(false);
    expect(useAdminStore.getState().modelConfigDeleteBlocked).toBe(false);
    release();
    await pending;

    const state = useAdminStore.getState();
    expect(state.modelConfigDeleting).toBe(false);
    expect(state.modelConfigDeleteError).toBe(false);
  });

  it("删除失败清进行中标记;非绑定错误不置 blocked", async () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
    });
    stubContractFetch({
      "DELETE /api/admin/model-configs/cfg-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });

    const result = await useAdminStore.getState().deleteModelConfig();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const state = useAdminStore.getState();
    expect(state.modelConfigDeleteError).toBe(true);
    expect(state.modelConfigDeleteBlocked).toBe(false);
    expect(state.modelConfigDeleting).toBe(false);
    expect(state.modelConfigs).toEqual([MODEL_VIEW_A]);
  });
});

describe("discardModelConfigDraft 边界", () => {
  it("多项清单还原非首位选中项全量原值并清标记", () => {
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A, MODEL_VIEW_B],
      selectedModelConfigId: "cfg-2",
      modelConfigDraft: { ...MODEL_DRAFT_B, name: "改过" },
      modelConfigSaveError: true,
      modelConfigFieldErrors: ["name"],
    });

    useAdminStore.getState().discardModelConfigDraft();

    const state = useAdminStore.getState();
    expect(state.modelConfigDraft).toEqual(MODEL_DRAFT_B);
    expect(state.modelConfigSaveError).toBe(false);
    expect(state.modelConfigFieldErrors).toEqual([]);
  });

  it("还原草稿保留非空 baseUrl", () => {
    const withBaseUrl = {
      ...MODEL_VIEW_A,
      id: "cfg-3",
      baseUrl: "https://api.x.com",
    };
    useAdminStore.setState({
      modelConfigs: [withBaseUrl],
      selectedModelConfigId: "cfg-3",
      modelConfigDraft: {
        id: "cfg-3",
        name: "改过",
        providerType: "",
        model: "",
        apiKey: "",
        baseUrl: "",
      },
    });

    useAdminStore.getState().discardModelConfigDraft();

    expect(useAdminStore.getState().modelConfigDraft?.baseUrl).toBe(
      "https://api.x.com",
    );
  });

  it("选中项不在清单时放弃为空操作", () => {
    const marker = {
      id: "cfg-x",
      name: "草稿标记",
      providerType: "p",
      model: "m",
      apiKey: "k",
      baseUrl: "b",
    };
    useAdminStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "ghost",
      modelConfigDraft: marker,
    });

    useAdminStore.getState().discardModelConfigDraft();

    expect(useAdminStore.getState().modelConfigDraft).toEqual(marker);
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
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...updated, id: "agt-1" },
      agentToolIds: ["tool-1", "tool-2"],
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: updated });
    const putCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PUT",
    );
    expect(String(putCall?.[0])).toBe("/api/admin/agents/agt-1/tools");
    expect(JSON.parse(String(putCall?.[1]?.body))).toEqual({
      toolIds: ["tool-1", "tool-2"],
    });
    expect(useAdminStore.getState().saveError).toBe(false);
  });

  it("占位创建保存成功后工具集随持久 id 提交", async () => {
    useAdminStore.getState().createAgent("新建 Agent");
    const localId = useAdminStore.getState().selectedId;
    const fetchMock = stubContractFetch({
      "POST /api/admin/agents": { ok: true, data: { id: "agt-new" } },
      "PUT /api/admin/agents/agt-new/tools": { ok: true },
      "GET /api/admin/agents": { ok: true, data: [AGENT_VIEW] },
    });
    useAdminStore.setState({
      agents: [AGENT_VIEW, ...useAdminStore.getState().agents],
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

    const result = await useAdminStore.getState().saveDraft();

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
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...updated, id: "agt-1" },
      agentToolIds: ["tool-1"],
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: updated });
    expect(useAdminStore.getState().saveError).toBe(true);
  });

  it("agent 保存失败不发工具集请求", async () => {
    const fetchMock = stubContractFetch({
      "PATCH /api/admin/agents/agt-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
      "PUT /api/admin/agents/agt-1/tools": { ok: true },
    });
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: { ...AGENT_VIEW, chatConfig: AGENT_CHAT_CONFIG_DEFAULTS },
      agentToolIds: ["tool-1"],
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const putCalls = fetchMock.mock.calls.filter(
      (call) => (call[1]?.method ?? "GET") === "PUT",
    );
    expect(putCalls).toHaveLength(0);
    expect(useAdminStore.getState().saveError).toBe(true);
  });

  it("占位创建保存成功但工具集提交失败:置 saveError 不掩盖保存契约", async () => {
    useAdminStore.getState().createAgent("新建 Agent");
    const localId = useAdminStore.getState().selectedId;
    stubContractFetch({
      "POST /api/admin/agents": { ok: true, data: { id: "agt-new" } },
      "PUT /api/admin/agents/agt-new/tools": {
        ok: false,
        error: AI_ERROR.TOOL_DISABLED,
      } as never,
    });
    useAdminStore.setState({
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

    const result = await useAdminStore.getState().saveDraft();

    expect(result).toEqual({ ok: true, data: { id: "agt-new" } });
    expect(useAdminStore.getState().saveError).toBe(true);
  });
});

describe("发布域编排(AXY-26 骨架红靶,实现轨落地后转绿)", () => {
  it("requestPublish 置待变更态开风险弹窗并清失败标记", () => {
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      publishError: true,
    });

    useAdminStore.getState().requestPublish(true);

    expect(useAdminStore.getState().pendingPublish).toBe(true);
    expect(useAdminStore.getState().publishError).toBe(false);
  });

  it("requestPublish 未持久占位拦截不弹窗", () => {
    const placeholder = {
      ...AGENT_VIEW,
      id: "local-1",
      createdAt: "",
    };
    useAdminStore.setState({
      agents: [placeholder],
      selectedId: "local-1",
      draft: placeholder,
    });

    expect(() => useAdminStore.getState().requestPublish(true)).toThrow();

    expect(useAdminStore.getState().pendingPublish).toBeNull();
  });

  it("confirmPublish 提交发布(幂等)并写回清单行与草稿,收弹窗", async () => {
    stubContractFetch({
      // 写端点成功无载荷(统一接口契约)
      "PUT /api/admin/agents/agt-1/publish": { ok: true },
    });
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: AGENT_VIEW,
      pendingPublish: false,
    });

    const result = await useAdminStore.getState().confirmPublish();

    expect(result?.ok).toBe(true);
    expect(useAdminStore.getState().agents[0]?.published).toBe(false);
    expect(useAdminStore.getState().draft?.published).toBe(false);
    expect(useAdminStore.getState().pendingPublish).toBeNull();
    expect(useAdminStore.getState().publishing).toBe(false);
  });

  it("confirmPublish 失败置 publishError 留弹窗重试(BR-05)", async () => {
    stubContractFetch({
      "PUT /api/admin/agents/agt-1/publish": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: AGENT_VIEW,
      pendingPublish: false,
    });

    await useAdminStore.getState().confirmPublish();

    expect(useAdminStore.getState().publishError).toBe(true);
    expect(useAdminStore.getState().pendingPublish).toBe(false);
  });

  it("cancelPublish 收弹窗清失败标记,发布状态不变(AC-3)", () => {
    useAdminStore.setState({
      agents: [AGENT_VIEW],
      pendingPublish: false,
      publishError: true,
    });

    useAdminStore.getState().cancelPublish();

    expect(useAdminStore.getState().pendingPublish).toBeNull();
    expect(useAdminStore.getState().publishError).toBe(false);
    expect(useAdminStore.getState().agents[0]?.published).toBe(true);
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

    const result = await useAdminStore.getState().loadPositions();

    expect(result?.ok).toBe(true);
    expect(useAdminStore.getState().positions).toEqual([POSITION_VIEW]);
    expect(useAdminStore.getState().positionsLoadError).toBe(false);
  });

  it("createPosition 占位置顶置选中,空草稿预填占位名", () => {
    useAdminStore.getState().createPosition("新建职位");

    const state = useAdminStore.getState();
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
    useAdminStore.setState({
      positions: [{ ...POSITION_VIEW, id: "pos-local-1", name: "示例职位乙" }],
      selectedPositionId: "pos-local-1",
      positionDraft: {
        id: "pos-local-1",
        name: "示例职位乙",
        basePrompt: "提示词原文",
      },
    });

    const result = await useAdminStore.getState().savePositionDraft();

    expect(result?.ok).toBe(true);
    // 创建 POST + 成功后重载清单 GET(对齐 store 既有「成功后重载」先例)
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("deletePosition 命中行硬删并清选中与草稿", async () => {
    stubContractFetch({ "DELETE /api/admin/positions/pos-1": { ok: true } });
    useAdminStore.setState({
      positions: [POSITION_VIEW],
      selectedPositionId: "pos-1",
      positionDraft: {
        id: "pos-1",
        name: "示例职位甲",
        basePrompt: "提示词原文",
      },
    });

    const result = await useAdminStore.getState().deletePosition();

    expect(result?.ok).toBe(true);
    expect(useAdminStore.getState().positions).toEqual([]);
    expect(useAdminStore.getState().selectedPositionId).toBeNull();
    expect(useAdminStore.getState().positionDraft).toBeNull();
  });
});

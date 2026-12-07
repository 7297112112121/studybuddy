/**
 * admin store 测试:fetch 全桩(vi.stubGlobal),断言管理面板编排——清单
 * 装载与竞态丢弃、选中草稿还原(chatConfig 默认填充)、占位创建置顶、
 * 保存创建/更新双分支、失败置位与放弃还原;面板呈现不归本 store。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR, type ApiResult } from "@/common/error";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/features/admin/utils";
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
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const reloadCall = fetchMock.mock.calls[1];
    expect(String(reloadCall?.[0])).toBe("/api/admin/agents");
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
    // 选中切持久 id,草稿以回执视图还原(apiKey 恒空)
    expect(useAdminStore.getState().selectedModelConfigId).toBe("cfg-1");
    expect(useAdminStore.getState().modelConfigDraft?.apiKey).toBe("");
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

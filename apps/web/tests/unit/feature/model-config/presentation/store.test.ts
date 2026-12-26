/**
 * model-config store 编排测试:fetch 全桩(vi.stubGlobal),断言清单装载
 * 与竞态、选中/占位草稿还原(apiKey 恒空)、保存创建/更新分派与提交门、
 * 删除编排(含被绑定阻止分臂)与放弃还原;面板呈现归组件测试轨。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR, type ApiResult } from "@/config/error";
import { useModelConfigStore } from "@/feature/model-config/presentation/store";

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
  useModelConfigStore.setState(useModelConfigStore.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const MODEL_CONFIG_VIEW = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  credentialId: "cred-1",
  baseUrl: null,
  contextLimit: null,
  createdAt: "2026-12-07T10:00:00",
  updatedAt: "2026-12-07T10:00:00",
};

describe("store 初始状态", () => {
  it("初始状态各失败与进行中标记干净、清单为空、选中为空", () => {
    const state = useModelConfigStore.getInitialState();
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

describe("loadModelConfigs 装载编排", () => {
  it("清单写入模型配置状态,失败置 modelConfigsLoadError", async () => {
    stubContractFetch({
      "/api/admin/model-configs": { ok: true, data: [MODEL_CONFIG_VIEW] },
    });

    const result = await useModelConfigStore.getState().loadModelConfigs();

    expect(result).toEqual({ ok: true, data: [MODEL_CONFIG_VIEW] });
    expect(useModelConfigStore.getState().modelConfigs).toEqual([
      MODEL_CONFIG_VIEW,
    ]);
    expect(useModelConfigStore.getState().modelConfigsLoadError).toBe(false);

    stubContractFetch({
      "/api/admin/model-configs": { ok: false, error: API_ERROR.LOAD_FAILED },
    });
    await useModelConfigStore.getState().loadModelConfigs();
    expect(useModelConfigStore.getState().modelConfigsLoadError).toBe(true);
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

    const first = useModelConfigStore.getState().loadModelConfigs();
    const second = useModelConfigStore.getState().loadModelConfigs();
    releaseFirst();
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult).toBeNull();
    expect(secondResult).toEqual({ ok: true, data: [MODEL_CONFIG_VIEW] });
    expect(useModelConfigStore.getState().modelConfigs).toEqual([
      MODEL_CONFIG_VIEW,
    ]);
  });
});

const MODEL_VIEW_A = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  credentialId: "cred-1",
  baseUrl: null,
  contextLimit: null,
  createdAt: "2026-12-07T10:00:00",
  updatedAt: "2026-12-07T10:00:00",
};

describe("模型配置编辑切片", () => {
  it("selectModelConfig 以全量值还原草稿,apiKey 恒空", () => {
    useModelConfigStore.setState({ modelConfigs: [MODEL_VIEW_A] });

    useModelConfigStore.getState().selectModelConfig("cfg-1");

    const state = useModelConfigStore.getState();
    expect(state.selectedModelConfigId).toBe("cfg-1");
    expect(state.modelConfigDraft).toEqual({
      id: "cfg-1",
      name: "deepseek-主力",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      apiKey: "",
      baseUrl: "",
      contextLimit: "",
    });
  });

  it("创建占位项:apiKey 新建必填,拦截不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useModelConfigStore.getState().createModelConfig("新建模型配置");
    useModelConfigStore.setState({
      modelConfigDraft: {
        ...useModelConfigStore.getState().modelConfigDraft!,
        apiKey: "",
      },
    });

    const result = await useModelConfigStore.getState().saveModelConfigDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useModelConfigStore.getState().modelConfigFieldErrors).toContain(
      "apiKey",
    );
  });

  it("新建保存走创建端点并重载清单", async () => {
    useModelConfigStore.getState().createModelConfig("新建模型配置");
    useModelConfigStore.setState({
      modelConfigDraft: {
        ...useModelConfigStore.getState().modelConfigDraft!,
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

    const result = await useModelConfigStore.getState().saveModelConfigDraft();

    expect(result).toEqual({ ok: true, data: MODEL_VIEW_A });
    expect(posts).toBe(1);
    // 选中切持久 id,草稿以回执视图还原(apiKey 恒空,baseUrl 空值归零)
    expect(useModelConfigStore.getState().selectedModelConfigId).toBe("cfg-1");
    expect(useModelConfigStore.getState().modelConfigDraft?.apiKey).toBe("");
    expect(useModelConfigStore.getState().modelConfigDraft?.baseUrl).toBe("");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("更新保存 apiKey 留空提交,空 baseUrl 不携带,空上限折 null 携带", async () => {
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: {
        id: "cfg-1",
        name: "deepseek-改",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "",
        baseUrl: "",
        contextLimit: "",
      },
    });
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: true, data: MODEL_VIEW_A };
      }
      return { ok: true, data: [MODEL_VIEW_A] };
    });

    await useModelConfigStore.getState().saveModelConfigDraft();

    const patchCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PATCH",
    );
    expect(String(patchCall?.[0])).toBe("/api/admin/model-configs/cfg-1");
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({
      name: "deepseek-改",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      apiKey: "",
      contextLimit: null,
    });
  });

  it("删除被绑定配置置 blocked 标记且清单保留", async () => {
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
    });
    stubContractFetch({
      "DELETE /api/admin/model-configs/cfg-1": {
        ok: false,
        error: "AI_MODEL_CONFIG_IN_USE",
      },
    } as never);

    await useModelConfigStore.getState().deleteModelConfig();

    const state = useModelConfigStore.getState();
    expect(state.modelConfigDeleteBlocked).toBe(true);
    expect(state.modelConfigDeleteError).toBe(true);
    expect(state.modelConfigs).toEqual([MODEL_VIEW_A]);
  });

  it("删除成功清清单项与选中", async () => {
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
    });
    stubContractFetch({
      "DELETE /api/admin/model-configs/cfg-1": { ok: true },
    });

    await useModelConfigStore.getState().deleteModelConfig();

    const state = useModelConfigStore.getState();
    expect(state.modelConfigs).toEqual([]);
    expect(state.selectedModelConfigId).toBeNull();
    expect(state.modelConfigDeleteBlocked).toBe(false);
  });

  it("放弃草稿还原选中项全量原值", () => {
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: {
        id: "cfg-1",
        name: "改过",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "",
        baseUrl: "",
        contextLimit: "",
      },
    });

    useModelConfigStore.getState().discardModelConfigDraft();

    expect(useModelConfigStore.getState().modelConfigDraft?.name).toBe(
      "deepseek-主力",
    );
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
  contextLimit: "",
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
      contextLimit: "",
    };
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: null,
      modelConfigDraft: marker,
    });

    useModelConfigStore.getState().selectModelConfig("ghost");

    const state = useModelConfigStore.getState();
    expect(state.selectedModelConfigId).toBeNull();
    expect(state.modelConfigDraft).toEqual(marker);
  });

  it("多项清单选中非首位项并还原其全量值", () => {
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A, MODEL_VIEW_B],
    });

    useModelConfigStore.getState().selectModelConfig("cfg-2");

    const state = useModelConfigStore.getState();
    expect(state.selectedModelConfigId).toBe("cfg-2");
    expect(state.modelConfigDraft).toEqual({
      id: "cfg-2",
      name: "备用配置",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      apiKey: "",
      baseUrl: "",
      contextLimit: "",
    });
  });

  it("选中还原草稿时清保存失败与字段错误标记", () => {
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      modelConfigSaveError: true,
      modelConfigFieldErrors: ["name"],
    });

    useModelConfigStore.getState().selectModelConfig("cfg-1");

    const state = useModelConfigStore.getState();
    expect(state.modelConfigSaveError).toBe(false);
    expect(state.modelConfigFieldErrors).toEqual([]);
  });
});

describe("createModelConfig 占位契约", () => {
  it("占位草稿字段契约:model-local- 前缀、密钥空、错误标记清零", () => {
    useModelConfigStore.setState({
      modelConfigSaveError: true,
      modelConfigFieldErrors: ["name"],
    });

    useModelConfigStore.getState().createModelConfig("新建模型配置");

    const state = useModelConfigStore.getState();
    expect(state.selectedModelConfigId).toMatch(/^model-local-\d+$/);
    expect(state.modelConfigDraft).toEqual({
      id: state.selectedModelConfigId,
      name: "新建模型配置",
      providerType: "",
      model: "",
      apiKey: "",
      baseUrl: "",
      contextLimit: "",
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
      contextLimit: "",
    };
    useModelConfigStore.setState({ modelConfigFieldErrors: ["name"] });

    useModelConfigStore.getState().setModelConfigDraft(next);

    const state = useModelConfigStore.getState();
    expect(state.modelConfigDraft).toEqual(next);
    expect(state.modelConfigFieldErrors).toEqual([]);
  });
});

describe("saveModelConfigDraft 守卫与分支", () => {
  it("无选中配置保存为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useModelConfigStore.setState({
      selectedModelConfigId: null,
      modelConfigDraft: { ...MODEL_DRAFT_B },
    });

    const result = await useModelConfigStore.getState().saveModelConfigDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useModelConfigStore.getState().modelConfigFieldErrors).toEqual([]);
  });

  it("有选中无草稿保存为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: null,
    });

    const result = await useModelConfigStore.getState().saveModelConfigDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("多项清单更新非首位项:PATCH 指向选中项", async () => {
    useModelConfigStore.setState({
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

    await useModelConfigStore.getState().saveModelConfigDraft();

    const patchCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PATCH",
    );
    expect(String(patchCall?.[0])).toBe("/api/admin/model-configs/cfg-2");
  });

  it("非空 baseUrl 提交携带原值", async () => {
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDraft: {
        id: "cfg-1",
        name: "主力改",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "",
        baseUrl: "https://api.x.com",
        contextLimit: "",
      },
    });
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: true, data: MODEL_VIEW_A };
      }
      return { ok: true, data: [MODEL_VIEW_A] };
    });

    await useModelConfigStore.getState().saveModelConfigDraft();

    const patchCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PATCH",
    );
    expect(JSON.parse(String(patchCall?.[1]?.body))).toMatchObject({
      baseUrl: "https://api.x.com",
      contextLimit: null,
    });
  });

  it("新建保存失败置 modelConfigSaveError 且契约结果透传", async () => {
    useModelConfigStore.getState().createModelConfig("新建模型配置");
    useModelConfigStore.setState({
      modelConfigDraft: {
        ...useModelConfigStore.getState().modelConfigDraft!,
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

    const result = await useModelConfigStore.getState().saveModelConfigDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useModelConfigStore.getState().modelConfigSaveError).toBe(true);
  });

  it("更新保存失败置 modelConfigSaveError 且契约结果透传", async () => {
    useModelConfigStore.setState({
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

    const result = await useModelConfigStore.getState().saveModelConfigDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useModelConfigStore.getState().modelConfigSaveError).toBe(true);
  });

  it("更新保存成功清保存失败标记", async () => {
    useModelConfigStore.setState({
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

    await useModelConfigStore.getState().saveModelConfigDraft();

    expect(useModelConfigStore.getState().modelConfigSaveError).toBe(false);
  });

  it("新建保存成功以回执还原草稿含非空 baseUrl,并清失败标记", async () => {
    useModelConfigStore.setState({
      modelConfigSaveError: true,
      modelConfigFieldErrors: ["name"],
    });
    useModelConfigStore.getState().createModelConfig("新建模型配置");
    useModelConfigStore.setState({
      modelConfigDraft: {
        ...useModelConfigStore.getState().modelConfigDraft!,
        name: "新配置",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "sk-new",
        baseUrl: "https://api.x.com",
        contextLimit: "",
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

    await useModelConfigStore.getState().saveModelConfigDraft();

    const state = useModelConfigStore.getState();
    expect(state.modelConfigSaveError).toBe(false);
    expect(state.modelConfigFieldErrors).toEqual([]);
    expect(state.modelConfigDraft).toEqual({
      id: "cfg-1",
      name: "deepseek-主力",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      apiKey: "",
      baseUrl: "https://api.x.com",
      contextLimit: "",
    });
    const postCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "POST",
    );
    expect(JSON.parse(String(postCall?.[1]?.body))).toMatchObject({
      baseUrl: "https://api.x.com",
      contextLimit: null,
    });
  });

  it("选中项不在清单时按新建门校验(密钥必填),不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "ghost",
      modelConfigDraft: {
        id: "ghost",
        name: "主力改",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "",
        baseUrl: "",
        contextLimit: "",
      },
    });

    const result = await useModelConfigStore.getState().saveModelConfigDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useModelConfigStore.getState().modelConfigFieldErrors).toContain(
      "apiKey",
    );
  });

  it("local- 前缀且有服务端行的配置仍按新建提交", async () => {
    const persistedLocal = { ...MODEL_VIEW_A, id: "model-local-9" };
    const fetchMock = stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "POST") {
        return { ok: true, data: MODEL_VIEW_A };
      }
      return { ok: true, data: [persistedLocal] };
    });
    useModelConfigStore.setState({
      modelConfigs: [persistedLocal],
      selectedModelConfigId: "model-local-9",
      modelConfigDraft: {
        id: "model-local-9",
        name: "主力改",
        providerType: "deepseek_credential",
        model: "deepseek-chat",
        apiKey: "sk-new",
        baseUrl: "",
        contextLimit: "",
      },
    });

    await useModelConfigStore.getState().saveModelConfigDraft();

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
    useModelConfigStore.setState({
      modelConfigs: [{ ...MODEL_VIEW_A, id: "model-local-9" }],
      selectedModelConfigId: "model-local-9",
    });

    const result = await useModelConfigStore.getState().deleteModelConfig();

    expect(result).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    const state = useModelConfigStore.getState();
    expect(state.selectedModelConfigId).toBeNull();
    expect(state.modelConfigDraft).toBeNull();
    expect(state.modelConfigDeleting).toBe(false);
  });

  it("无选中配置删除为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});

    const result = await useModelConfigStore.getState().deleteModelConfig();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("选中项不在清单或未选中时删除为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "ghost",
    });

    expect(await useModelConfigStore.getState().deleteModelConfig()).toBeNull();

    useModelConfigStore.setState({ selectedModelConfigId: null });

    expect(await useModelConfigStore.getState().deleteModelConfig()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("多项清单删除非首位项:DELETE 指向选中项", async () => {
    const fetchMock = stubContractFetch({
      "DELETE /api/admin/model-configs/cfg-2": { ok: true },
    });
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A, MODEL_VIEW_B],
      selectedModelConfigId: "cfg-2",
    });

    await useModelConfigStore.getState().deleteModelConfig();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/model-configs/cfg-2",
      expect.objectContaining({ method: "DELETE" }),
    );
    const state = useModelConfigStore.getState();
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
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
      modelConfigDeleteError: true,
      modelConfigDeleteBlocked: true,
    });

    const pending = useModelConfigStore.getState().deleteModelConfig();
    expect(useModelConfigStore.getState().modelConfigDeleting).toBe(true);
    expect(useModelConfigStore.getState().modelConfigDeleteError).toBe(false);
    expect(useModelConfigStore.getState().modelConfigDeleteBlocked).toBe(false);
    release();
    await pending;

    const state = useModelConfigStore.getState();
    expect(state.modelConfigDeleting).toBe(false);
    expect(state.modelConfigDeleteError).toBe(false);
  });

  it("删除失败清进行中标记;非绑定错误不置 blocked", async () => {
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "cfg-1",
    });
    stubContractFetch({
      "DELETE /api/admin/model-configs/cfg-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });

    const result = await useModelConfigStore.getState().deleteModelConfig();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const state = useModelConfigStore.getState();
    expect(state.modelConfigDeleteError).toBe(true);
    expect(state.modelConfigDeleteBlocked).toBe(false);
    expect(state.modelConfigDeleting).toBe(false);
    expect(state.modelConfigs).toEqual([MODEL_VIEW_A]);
  });
});

describe("discardModelConfigDraft 边界", () => {
  it("多项清单还原非首位选中项全量原值并清标记", () => {
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A, MODEL_VIEW_B],
      selectedModelConfigId: "cfg-2",
      modelConfigDraft: { ...MODEL_DRAFT_B, name: "改过" },
      modelConfigSaveError: true,
      modelConfigFieldErrors: ["name"],
    });

    useModelConfigStore.getState().discardModelConfigDraft();

    const state = useModelConfigStore.getState();
    expect(state.modelConfigDraft).toEqual(MODEL_DRAFT_B);
    expect(state.modelConfigSaveError).toBe(false);
    expect(state.modelConfigFieldErrors).toEqual([]);
  });

  it("还原草稿保留非空 baseUrl", () => {
    const withBaseUrl = {
      ...MODEL_VIEW_A,
      id: "cfg-3",
      baseUrl: "https://api.x.com",
      contextLimit: null,
    };
    useModelConfigStore.setState({
      modelConfigs: [withBaseUrl],
      selectedModelConfigId: "cfg-3",
      modelConfigDraft: {
        id: "cfg-3",
        name: "改过",
        providerType: "",
        model: "",
        apiKey: "",
        baseUrl: "",
        contextLimit: "",
      },
    });

    useModelConfigStore.getState().discardModelConfigDraft();

    expect(useModelConfigStore.getState().modelConfigDraft?.baseUrl).toBe(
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
      contextLimit: "",
    };
    useModelConfigStore.setState({
      modelConfigs: [MODEL_VIEW_A],
      selectedModelConfigId: "ghost",
      modelConfigDraft: marker,
    });

    useModelConfigStore.getState().discardModelConfigDraft();

    expect(useModelConfigStore.getState().modelConfigDraft).toEqual(marker);
  });
});

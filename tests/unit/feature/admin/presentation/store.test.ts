/**
 * admin agent 配置持有层编排测试:fetch 全桩(vi.stubGlobal),断言清单
 * 装载与竞态丢弃、选中草稿还原(chatConfig 默认填充)、保存更新分支与
 * 保存链式提交(工具集)、失败置位与放弃还原、发布弹窗编排与 agent 工具
 * 集绑定段;面板呈现不归本持有层。创建/删除/引导编排已随 AXY-29 收敛
 * 退役(实例存在性归 python 服务启动装配),不再有对应用例。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR, type AiErrorCode } from "@/share/ai/error";
import { API_ERROR, type ApiErrorCode, type ApiResult } from "@/config/error";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import type { DispatchRuleView } from "@/feature/dispatch/validation";
import { useAdminAgentsStore } from "@/feature/admin/presentation/store";

type StubPayload =
  ApiResult<unknown, ApiErrorCode | AiErrorCode> | { ok: true };

function contractBody(payload: StubPayload): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** 按 URL+方法桩契约端点:清单读与更新写各自落键;发布等无载荷写端点
 *  成功臂无 data,类型放宽为裸 ok 形态。 */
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
  it("清单写入与 loaded 落定,不触碰已有草稿还原口径", async () => {
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [AGENT_VIEW] },
    });
    useAdminAgentsStore.setState({ selectedId: "agt-1" });

    const result = await useAdminAgentsStore.getState().loadAgents();

    expect(result).toEqual({ ok: true, data: [AGENT_VIEW] });
    const state = useAdminAgentsStore.getState();
    expect(state.agents).toEqual([AGENT_VIEW]);
    expect(state.loaded).toBe(true);
    expect(state.draft).toBeNull();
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

describe("选中与草稿还原", () => {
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

describe("saveDraft 更新分支", () => {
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

  it("更新载荷携带 memoryEnabled（AXY-57）", async () => {
    const bodies: unknown[] = [];
    stubContractFetch({}, (_url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        bodies.push(JSON.parse(String(init?.body)));
        return {
          ok: true,
          data: { ...AGENT_VIEW, memoryEnabled: true },
        };
      }
      return { ok: true };
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: {
        ...AGENT_VIEW,
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
        memoryEnabled: true,
      },
    });

    await useAdminAgentsStore.getState().saveDraft();

    expect(bodies[0]).toMatchObject({ memoryEnabled: true });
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

  it("未选模型拦截:fieldErrors 含 modelConfigId 且不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: {
        ...AGENT_VIEW,
        name: "正式名",
        systemPrompt: "提示词",
        modelConfigId: "",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAdminAgentsStore.getState().fieldErrors).toContain(
      "modelConfigId",
    );
  });
});

describe("saveDraft 预定义实例整表单分支(AXY-65)", () => {
  it("预定义实例保存走整表单 PATCH 并提交工具集,不调用模型换绑端点", async () => {
    const calls: string[] = [];
    const fetchMock = stubContractFetch({}, (url, init) => {
      const method = init?.method ?? "GET";
      calls.push(`${method} ${url}`);
      if (method === "PATCH" && url === "/api/admin/agents/agt-1") {
        return {
          ok: true,
          data: {
            ...AGENT_VIEW,
            name: "预定义新名",
            isPreset: true,
            modelConfigId: "cfg-9",
          },
        };
      }
      return { ok: true };
    });
    const presetAgent = { ...AGENT_VIEW, isPreset: true };
    useAdminAgentsStore.setState({
      agents: [presetAgent],
      selectedId: "agt-1",
      draft: {
        ...presetAgent,
        name: "预定义新名",
        modelConfigId: "cfg-9",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result?.ok).toBe(true);
    expect(calls).toEqual([
      "PATCH /api/admin/agents/agt-1",
      "PUT /api/admin/agents/agt-1/tools",
    ]);
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).includes("model-binding"),
      ),
    ).toBe(false);
    const state = useAdminAgentsStore.getState();
    expect(state.agents[0]?.name).toBe("预定义新名");
    expect(state.agents[0]?.isPreset).toBe(true);
    expect(state.saveError).toBe(false);
  });

  it("预定义实例保存失败置 saveError 且契约结果透传,清单不写回", async () => {
    const fetchMock = stubContractFetch({}, (url, init) => {
      if ((init?.method ?? "GET") === "PATCH") {
        return { ok: false, error: API_ERROR.SAVE_FAILED };
      }
      return { ok: true };
    });
    const presetAgent = { ...AGENT_VIEW, isPreset: true };
    useAdminAgentsStore.setState({
      agents: [presetAgent],
      selectedId: "agt-1",
      draft: {
        ...presetAgent,
        name: "预定义新名",
        modelConfigId: "cfg-9",
        chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
      },
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    expect(useAdminAgentsStore.getState().saveError).toBe(true);
    expect(useAdminAgentsStore.getState().agents[0]?.name).toBe(
      AGENT_VIEW.name,
    );
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).includes("model-binding"),
      ),
    ).toBe(false);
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

  it("多项清单还原非首位选中项", () => {
    const AGENT_VIEW_B = { ...AGENT_VIEW, id: "agt-2", name: "示例 agent 乙" };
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
    const AGENT_VIEW_B = { ...AGENT_VIEW, id: "agt-2", name: "示例 agent 乙" };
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

const AGENT_VIEW_B = { ...AGENT_VIEW, id: "agt-2", name: "示例 agent 乙" };

describe("store 初始状态", () => {
  it("初始状态各失败与进行中标记干净、集合为空、选中为空", () => {
    const state = useAdminAgentsStore.getInitialState();
    expect(state.agents).toEqual([]);
    expect(state.selectedId).toBeNull();
    expect(state.draft).toBeNull();
    expect(state.saveError).toBe(false);
    expect(state.fieldErrors).toEqual([]);
    expect(state.loadError).toBe(false);
    expect(state.loaded).toBe(false);
    expect(state.agentToolIds).toEqual([]);
    expect(state.publishing).toBe(false);
    expect(state.publishError).toBe(false);
    expect(state.pendingPublish).toBeNull();
  });
});

describe("loadAgents 装载合并", () => {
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
});

describe("发布域编排(AXY-26 骨架红靶,实现轨落地后转绿)", () => {
  it("requestPublish 置待变更态开风险弹窗并清失败标记", () => {
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      publishError: true,
      publishErrorCode: AI_ERROR.MODEL_MISSING,
    });

    useAdminAgentsStore.getState().requestPublish(true);

    expect(useAdminAgentsStore.getState().pendingPublish).toBe(true);
    expect(useAdminAgentsStore.getState().publishError).toBe(false);
    expect(useAdminAgentsStore.getState().publishErrorCode).toBeNull();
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
    expect(useAdminAgentsStore.getState().publishErrorCode).toBe(
      API_ERROR.SAVE_FAILED,
    );
    expect(useAdminAgentsStore.getState().pendingPublish).toBe(false);
  });

  it("confirmPublish MODEL_MISSING 失败随码写回,弹窗按码呈现先绑模型指引(BR-4)", async () => {
    stubContractFetch({
      "PUT /api/admin/agents/agt-1/publish": {
        ok: false,
        error: AI_ERROR.MODEL_MISSING,
      },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: AGENT_VIEW,
      pendingPublish: true,
    });

    await useAdminAgentsStore.getState().confirmPublish();

    expect(useAdminAgentsStore.getState().publishError).toBe(true);
    expect(useAdminAgentsStore.getState().publishErrorCode).toBe(
      AI_ERROR.MODEL_MISSING,
    );
    expect(useAdminAgentsStore.getState().pendingPublish).toBe(true);
  });

  it("cancelPublish 收弹窗清失败标记,发布状态不变(AC-3)", () => {
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      pendingPublish: false,
      publishError: true,
      publishErrorCode: AI_ERROR.MODEL_MISSING,
    });

    useAdminAgentsStore.getState().cancelPublish();

    expect(useAdminAgentsStore.getState().pendingPublish).toBeNull();
    expect(useAdminAgentsStore.getState().publishError).toBe(false);
    expect(useAdminAgentsStore.getState().publishErrorCode).toBeNull();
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

describe("创建/删除编排(AXY-31 骨架红靶,实现轨落地后转绿)", () => {
  it("requestCreate 开新建弹窗并清失败标记", () => {
    useAdminAgentsStore.setState({ createError: true });

    useAdminAgentsStore.getState().requestCreate();

    expect(useAdminAgentsStore.getState().createOpen).toBe(true);
    expect(useAdminAgentsStore.getState().createError).toBe(false);
  });

  it("submitCreate 提交创建,成功刷新清单并选中新项,收弹窗", async () => {
    stubContractFetch({
      "POST /api/admin/agents": { ok: true, data: { id: "agt-new" } },
      "GET /api/admin/agents": {
        ok: true,
        data: [{ ...AGENT_VIEW, id: "agt-new", name: "新伙伴", createdAt: "" }],
      },
    });
    useAdminAgentsStore.setState({ agents: [], selectedId: null, draft: null });

    const result = await useAdminAgentsStore
      .getState()
      .submitCreate({ name: "新伙伴" });

    expect(result?.ok).toBe(true);
    expect(useAdminAgentsStore.getState().agents[0]?.id).toBe("agt-new");
    expect(useAdminAgentsStore.getState().selectedId).toBe("agt-new");
    expect(useAdminAgentsStore.getState().createOpen).toBe(false);
    expect(useAdminAgentsStore.getState().creating).toBe(false);
  });

  it("submitCreate 失败置 createError 留弹窗重试", async () => {
    stubContractFetch({
      "POST /api/admin/agents": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });

    const result = await useAdminAgentsStore
      .getState()
      .submitCreate({ name: "失败" });

    expect(result?.ok).toBe(false);
    expect(useAdminAgentsStore.getState().createError).toBe(true);
    expect(useAdminAgentsStore.getState().createOpen).toBe(true);
  });

  it("requestDelete 置待删除态开确认弹窗", () => {
    useAdminAgentsStore.getState().requestDelete("agt-1");

    expect(useAdminAgentsStore.getState().pendingDeleteId).toBe("agt-1");
  });

  it("confirmDelete 提交删除,成功刷新清单并清选中与草稿,收弹窗", async () => {
    stubContractFetch({
      "DELETE /api/admin/agents/agt-1": { ok: true },
      "GET /api/admin/agents": { ok: true, data: [] },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      draft: AGENT_VIEW,
      pendingDeleteId: "agt-1",
    });

    const result = await useAdminAgentsStore.getState().confirmDelete();

    expect(result?.ok).toBe(true);
    expect(useAdminAgentsStore.getState().agents).toEqual([]);
    expect(useAdminAgentsStore.getState().selectedId).toBeNull();
    expect(useAdminAgentsStore.getState().draft).toBeNull();
    expect(useAdminAgentsStore.getState().pendingDeleteId).toBeNull();
  });

  it("confirmDelete 失败置 deleteError 留弹窗重试", async () => {
    stubContractFetch({
      "DELETE /api/admin/agents/agt-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.setState({ pendingDeleteId: "agt-1" });

    const result = await useAdminAgentsStore.getState().confirmDelete();

    expect(result?.ok).toBe(false);
    expect(useAdminAgentsStore.getState().deleteError).toBe(true);
    expect(useAdminAgentsStore.getState().pendingDeleteId).toBe("agt-1");
  });

  it("cancelCreate/cancelDelete 关弹窗清失败标记,状态不变", () => {
    useAdminAgentsStore.setState({
      createOpen: true,
      createError: true,
      pendingDeleteId: "agt-1",
      deleteError: true,
    });

    useAdminAgentsStore.getState().cancelCreate();
    useAdminAgentsStore.getState().cancelDelete();

    expect(useAdminAgentsStore.getState().createOpen).toBe(false);
    expect(useAdminAgentsStore.getState().createError).toBe(false);
    expect(useAdminAgentsStore.getState().pendingDeleteId).toBeNull();
    expect(useAdminAgentsStore.getState().deleteError).toBe(false);
  });
});

// ── 投送域编排(AXY-32,实现轨红靶) ──

const DISPATCH_RULE_VIEW: DispatchRuleView = {
  id: "r-1",
  agentId: "agt-1",
  scheduleSpec: { mode: "daily", time: "08:00" },
  actionType: "report",
  contentText: "检查学习计划并汇报进度",
  enabled: false,
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
};

const DISPATCH_CREATE_INPUT = {
  agentId: "agt-1",
  scheduleSpec: { mode: "daily", time: "08:00" },
  actionType: "report",
  contentText: "检查学习计划并汇报进度",
  enabled: true,
} as const;

describe("loadDispatchRules 装载编排(AXY-32)", () => {
  it("清单写入与落定,失败置 dispatchLoadError", async () => {
    stubContractFetch({
      "GET /api/admin/dispatch-rules?agentId=agt-1": {
        ok: true,
        data: [DISPATCH_RULE_VIEW],
      },
    });

    const result = await useAdminAgentsStore
      .getState()
      .loadDispatchRules("agt-1");

    expect(result?.ok).toBe(true);
    const state = useAdminAgentsStore.getState();
    expect(state.dispatchRules).toEqual([DISPATCH_RULE_VIEW]);
    expect(state.dispatchLoaded).toBe(true);
    expect(state.dispatchLoadError).toBe(false);

    stubContractFetch({
      "GET /api/admin/dispatch-rules?agentId=agt-1": {
        ok: false,
        error: API_ERROR.LOAD_FAILED,
      },
    });
    await useAdminAgentsStore.getState().loadDispatchRules("agt-1");
    expect(useAdminAgentsStore.getState().dispatchLoadError).toBe(true);
  });
});

describe("submitDispatchCreate 创建编排(AXY-32)", () => {
  it("提交创建携带选中 agent,成功刷新清单并收弹窗", async () => {
    const fetchMock = stubContractFetch({
      "POST /api/admin/dispatch-rules": { ok: true, data: { id: "r-new" } },
      "GET /api/admin/dispatch-rules?agentId=agt-1": {
        ok: true,
        data: [DISPATCH_RULE_VIEW],
      },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      dispatchCreateOpen: true,
    });

    const result = await useAdminAgentsStore
      .getState()
      .submitDispatchCreate(DISPATCH_CREATE_INPUT);

    expect(result?.ok).toBe(true);
    const postCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "POST",
    );
    expect(String(postCall?.[0])).toBe("/api/admin/dispatch-rules");
    expect(JSON.parse(String(postCall?.[1]?.body))).toMatchObject({
      agentId: "agt-1",
      contentText: "检查学习计划并汇报进度",
    });
    const state = useAdminAgentsStore.getState();
    expect(state.dispatchRules).toEqual([DISPATCH_RULE_VIEW]);
    expect(state.dispatchCreateOpen).toBe(false);
    expect(state.dispatchCreating).toBe(false);
    expect(state.dispatchError).toBe(false);
  });

  it("失败置 dispatchError 留弹窗重试,清单不变", async () => {
    stubContractFetch({
      "POST /api/admin/dispatch-rules": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      dispatchCreateOpen: true,
    });

    const result = await useAdminAgentsStore
      .getState()
      .submitDispatchCreate(DISPATCH_CREATE_INPUT);

    expect(result?.ok).toBe(false);
    const state = useAdminAgentsStore.getState();
    expect(state.dispatchError).toBe(true);
    expect(state.dispatchCreateOpen).toBe(true);
    expect(state.dispatchCreating).toBe(false);
    expect(state.dispatchRules).toEqual([]);
  });

  it("无选中项为空操作(不发请求)", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({ selectedId: null });

    const result = await useAdminAgentsStore
      .getState()
      .submitDispatchCreate(DISPATCH_CREATE_INPUT);

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("confirmDispatchToggle 启停编排(AXY-32)", () => {
  it("提交启停,成功刷新清单收弹窗", async () => {
    const fetchMock = stubContractFetch({
      "PUT /api/admin/dispatch-rules/r-1/enabled": { ok: true },
      "GET /api/admin/dispatch-rules?agentId=agt-1": {
        ok: true,
        data: [{ ...DISPATCH_RULE_VIEW, enabled: true }],
      },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      pendingDispatchToggle: { ruleId: "r-1", enabled: true },
    });

    const result = await useAdminAgentsStore.getState().confirmDispatchToggle();

    expect(result?.ok).toBe(true);
    const putCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "PUT",
    );
    expect(String(putCall?.[0])).toBe("/api/admin/dispatch-rules/r-1/enabled");
    expect(JSON.parse(String(putCall?.[1]?.body))).toEqual({ enabled: true });
    const state = useAdminAgentsStore.getState();
    expect(state.dispatchRules[0]?.enabled).toBe(true);
    expect(state.pendingDispatchToggle).toBeNull();
    expect(state.dispatchToggling).toBe(false);
  });

  it("失败置 dispatchToggleError 留弹窗重试", async () => {
    stubContractFetch({
      "PUT /api/admin/dispatch-rules/r-1/enabled": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.setState({
      pendingDispatchToggle: { ruleId: "r-1", enabled: true },
    });

    const result = await useAdminAgentsStore.getState().confirmDispatchToggle();

    expect(result?.ok).toBe(false);
    const state = useAdminAgentsStore.getState();
    expect(state.dispatchToggleError).toBe(true);
    expect(state.pendingDispatchToggle).toEqual({
      ruleId: "r-1",
      enabled: true,
    });
  });

  it("cancelDispatchToggle 收弹窗清失败标记,清单不变", () => {
    useAdminAgentsStore.setState({
      pendingDispatchToggle: { ruleId: "r-1", enabled: false },
      dispatchToggleError: true,
    });

    useAdminAgentsStore.getState().cancelDispatchToggle();

    const state = useAdminAgentsStore.getState();
    expect(state.pendingDispatchToggle).toBeNull();
    expect(state.dispatchToggleError).toBe(false);
    expect(state.dispatchRules).toEqual([]);
  });
});

describe("confirmDispatchDelete 删除编排(AXY-32)", () => {
  it("提交删除,成功刷新清单收弹窗", async () => {
    const fetchMock = stubContractFetch({
      "DELETE /api/admin/dispatch-rules/r-1": { ok: true },
      "GET /api/admin/dispatch-rules?agentId=agt-1": { ok: true, data: [] },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_VIEW],
      selectedId: "agt-1",
      dispatchRules: [DISPATCH_RULE_VIEW],
      pendingDispatchDeleteId: "r-1",
    });

    const result = await useAdminAgentsStore.getState().confirmDispatchDelete();

    expect(result?.ok).toBe(true);
    const deleteCall = fetchMock.mock.calls.find(
      (call) => (call[1]?.method ?? "GET") === "DELETE",
    );
    expect(String(deleteCall?.[0])).toBe("/api/admin/dispatch-rules/r-1");
    const state = useAdminAgentsStore.getState();
    expect(state.dispatchRules).toEqual([]);
    expect(state.pendingDispatchDeleteId).toBeNull();
    expect(state.dispatchDeleting).toBe(false);
  });

  it("失败置 dispatchDeleteError 留弹窗重试", async () => {
    stubContractFetch({
      "DELETE /api/admin/dispatch-rules/r-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.setState({ pendingDispatchDeleteId: "r-1" });

    const result = await useAdminAgentsStore.getState().confirmDispatchDelete();

    expect(result?.ok).toBe(false);
    const state = useAdminAgentsStore.getState();
    expect(state.dispatchDeleteError).toBe(true);
    expect(state.pendingDispatchDeleteId).toBe("r-1");
  });

  it("cancelDispatchDelete 收弹窗清失败标记", () => {
    useAdminAgentsStore.setState({
      pendingDispatchDeleteId: "r-1",
      dispatchDeleteError: true,
    });

    useAdminAgentsStore.getState().cancelDispatchDelete();

    const state = useAdminAgentsStore.getState();
    expect(state.pendingDispatchDeleteId).toBeNull();
    expect(state.dispatchDeleteError).toBe(false);
  });
});

// ── 变异加固组:初始态全集/失败臂复位/空守卫/多项清单合并(新增断言) ──

describe("初始状态全集(变异加固)", () => {
  it("创建/删除/投送域初始态逐字段干净", () => {
    const state = useAdminAgentsStore.getInitialState();
    expect(state.createOpen).toBe(false);
    expect(state.creating).toBe(false);
    expect(state.createError).toBe(false);
    expect(state.pendingDeleteId).toBeNull();
    expect(state.deleting).toBe(false);
    expect(state.deleteError).toBe(false);
    expect(state.dispatchRules).toEqual([]);
    expect(state.dispatchLoaded).toBe(false);
    expect(state.dispatchLoadError).toBe(false);
    expect(state.dispatchCreateOpen).toBe(false);
    expect(state.dispatchCreating).toBe(false);
    expect(state.dispatchError).toBe(false);
    expect(state.pendingDispatchToggle).toBeNull();
    expect(state.dispatchToggling).toBe(false);
    expect(state.dispatchToggleError).toBe(false);
    expect(state.pendingDispatchDeleteId).toBeNull();
    expect(state.dispatchDeleting).toBe(false);
    expect(state.dispatchDeleteError).toBe(false);
  });
});

describe("投送域失败臂标记复位(变异加固)", () => {
  it("loadDispatchRules 失败:装载落定且错误置位", async () => {
    stubContractFetch({
      "GET /api/admin/dispatch-rules?agentId=agt-1": {
        ok: false,
        error: API_ERROR.LOAD_FAILED,
      },
    });

    await useAdminAgentsStore.getState().loadDispatchRules("agt-1");

    const state = useAdminAgentsStore.getState();
    expect(state.dispatchLoaded).toBe(true);
    expect(state.dispatchLoadError).toBe(true);
  });

  it("toggle 失败:在途复位、错误置位、待变更保留", async () => {
    stubContractFetch({
      "PUT /api/admin/dispatch-rules/r-1/enabled": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.setState({
      pendingDispatchToggle: { ruleId: "r-1", enabled: true },
    });

    await useAdminAgentsStore.getState().confirmDispatchToggle();

    const state = useAdminAgentsStore.getState();
    expect(state.dispatchToggling).toBe(false);
    expect(state.dispatchToggleError).toBe(true);
    expect(state.pendingDispatchToggle).toEqual({
      ruleId: "r-1",
      enabled: true,
    });
  });

  it("delete 失败:在途复位、错误置位、待删除保留", async () => {
    stubContractFetch({
      "DELETE /api/admin/dispatch-rules/r-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.setState({ pendingDispatchDeleteId: "r-1" });

    await useAdminAgentsStore.getState().confirmDispatchDelete();

    const state = useAdminAgentsStore.getState();
    expect(state.dispatchDeleting).toBe(false);
    expect(state.dispatchDeleteError).toBe(true);
    expect(state.pendingDispatchDeleteId).toBe("r-1");
  });

  it("cancelDispatchCreate 收弹窗清失败标记", () => {
    useAdminAgentsStore.setState({
      dispatchCreateOpen: true,
      dispatchError: true,
    });

    useAdminAgentsStore.getState().cancelDispatchCreate();

    const state = useAdminAgentsStore.getState();
    expect(state.dispatchCreateOpen).toBe(false);
    expect(state.dispatchError).toBe(false);
  });
});

describe("投送域空守卫(变异加固)", () => {
  it("confirmDispatchToggle 无待变更项:空操作不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({ pendingDispatchToggle: null });

    const result = await useAdminAgentsStore.getState().confirmDispatchToggle();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("confirmDispatchDelete 无待删除项:空操作不发请求", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({ pendingDispatchDeleteId: null });

    const result = await useAdminAgentsStore.getState().confirmDispatchDelete();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("清单合并与发布选中项(变异加固)", () => {
  it("loadAgents 多项清单:草稿不随装载还原", async () => {
    const AGENT_B = { ...AGENT_VIEW, id: "agt-2", name: "乙" };
    stubContractFetch({
      "/api/admin/agents": { ok: true, data: [AGENT_VIEW, AGENT_B] },
    });
    useAdminAgentsStore.setState({ selectedId: "agt-2", draft: null });

    await useAdminAgentsStore.getState().loadAgents();

    const state = useAdminAgentsStore.getState();
    expect(state.agents).toHaveLength(2);
    expect(state.draft).toBeNull();
  });

  it("confirmPublish 多项清单只写回选中项", async () => {
    const AGENT_UNPUBLISHED = { ...AGENT_VIEW, published: false };
    const AGENT_B_UNPUBLISHED = {
      ...AGENT_VIEW,
      id: "agt-2",
      name: "乙",
      published: false,
    };
    stubContractFetch({
      "PUT /api/admin/agents/agt-2/publish": { ok: true },
    });
    useAdminAgentsStore.setState({
      agents: [AGENT_UNPUBLISHED, AGENT_B_UNPUBLISHED],
      selectedId: "agt-2",
      draft: AGENT_B_UNPUBLISHED,
      pendingPublish: true,
    });

    await useAdminAgentsStore.getState().confirmPublish();

    const state = useAdminAgentsStore.getState();
    expect(state.agents[0]?.published).toBe(false);
    expect(state.agents[1]?.published).toBe(true);
  });

  it("confirmPublish 无选中项为空操作", async () => {
    const fetchMock = stubContractFetch({});
    useAdminAgentsStore.setState({ selectedId: null, pendingPublish: true });

    const result = await useAdminAgentsStore.getState().confirmPublish();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("预定义配置更新确认编排(AXY-66)", () => {
  const PRESET_AGENT = {
    ...AGENT_VIEW,
    isPreset: true,
    presetUpdateAvailable: true,
    modelConfigId: "cfg-1",
    memoryEnabled: true,
  };
  const PRESET_VIEW = {
    presetId: "helper-agent",
    name: "作业批改助手",
    description: "系统预定义作业批改助手",
    systemPrompt: "新提示词",
    added: true,
    agentId: "agt-1",
  };
  const UPDATED_VIEW = {
    ...PRESET_AGENT,
    name: "作业批改助手",
    systemPrompt: "新提示词",
    presetUpdateAvailable: false,
  };

  /** 取某方法某 URL 的请求 init(未命中回 undefined)。 */
  function requestInit(
    fetchMock: ReturnType<typeof stubContractFetch>,
    method: string,
    url: string,
  ): RequestInit | undefined {
    const call = fetchMock.mock.calls.find(([calledUrl, init]) => {
      const href =
        typeof calledUrl === "string" ? calledUrl : String(calledUrl);
      return href === url && (init?.method ?? "GET") === method;
    });
    return call?.[1];
  }

  it("requestPresetUpdate 仅开确认弹窗并清失败态", () => {
    useAdminAgentsStore.setState({
      agents: [PRESET_AGENT],
      selectedId: "agt-1",
      draft: PRESET_AGENT,
      presetUpdateError: "failed",
    });

    useAdminAgentsStore.getState().requestPresetUpdate();

    const state = useAdminAgentsStore.getState();
    expect(state.pendingPresetUpdate).toBe(true);
    expect(state.presetUpdateError).toBeNull();
  });

  it("cancelPresetUpdate 关闭弹窗清失败态且配置不变", () => {
    useAdminAgentsStore.setState({
      agents: [PRESET_AGENT],
      selectedId: "agt-1",
      draft: PRESET_AGENT,
      pendingPresetUpdate: true,
      presetUpdateError: "failed",
    });

    useAdminAgentsStore.getState().cancelPresetUpdate();

    const state = useAdminAgentsStore.getState();
    expect(state.pendingPresetUpdate).toBe(false);
    expect(state.presetUpdateError).toBeNull();
    expect(state.agents).toEqual([PRESET_AGENT]);
    expect(state.draft).toEqual(PRESET_AGENT);
  });

  it("confirmPresetUpdate 成功:定义提供字段 + 当前绑定/记忆走整表单 PATCH,写回清单与草稿并清标识", async () => {
    const fetchMock = stubContractFetch({
      "/api/admin/preset-agents": {
        ok: true,
        data: { presets: [PRESET_VIEW] },
      },
      "PATCH /api/admin/agents/agt-1": { ok: true, data: UPDATED_VIEW },
    });
    useAdminAgentsStore.setState({
      agents: [PRESET_AGENT],
      selectedId: "agt-1",
      draft: { ...PRESET_AGENT, name: "草稿未保存名" },
      pendingPresetUpdate: true,
    });

    const result = await useAdminAgentsStore.getState().confirmPresetUpdate();

    expect(result).toEqual({ ok: true, data: UPDATED_VIEW });
    const state = useAdminAgentsStore.getState();
    expect(state.agents).toEqual([UPDATED_VIEW]);
    expect(state.draft).toEqual(UPDATED_VIEW);
    expect(state.pendingPresetUpdate).toBe(false);
    expect(state.presetUpdating).toBe(false);
    expect(state.presetUpdateError).toBeNull();
    const patchInit = requestInit(
      fetchMock,
      "PATCH",
      "/api/admin/agents/agt-1",
    );
    expect(JSON.parse(String(patchInit?.body))).toEqual({
      name: "作业批改助手",
      systemPrompt: "新提示词",
      modelConfigId: "cfg-1",
      memoryEnabled: true,
    });
    // 覆盖不触碰工具集与发布状态(无 /tools、/publish 提交)
    const urls = fetchMock.mock.calls.map(([calledUrl]) => String(calledUrl));
    expect(urls.some((url) => url.includes("/tools"))).toBe(false);
    expect(urls.some((url) => url.includes("/publish"))).toBe(false);
  });

  it("confirmPresetUpdate 定义省略字段不进入提交载荷(不比对不覆盖)", async () => {
    const fetchMock = stubContractFetch({
      "/api/admin/preset-agents": {
        ok: true,
        data: {
          presets: [
            {
              presetId: "helper-agent",
              name: "作业批改助手",
              description: "说明",
              added: true,
              agentId: "agt-1",
            },
          ],
        },
      },
      "PATCH /api/admin/agents/agt-1": {
        ok: true,
        data: {
          ...UPDATED_VIEW,
          systemPrompt: AGENT_VIEW.systemPrompt,
        },
      },
    });
    useAdminAgentsStore.setState({
      agents: [PRESET_AGENT],
      selectedId: "agt-1",
      draft: PRESET_AGENT,
      pendingPresetUpdate: true,
    });

    await useAdminAgentsStore.getState().confirmPresetUpdate();

    const patchInit = requestInit(
      fetchMock,
      "PATCH",
      "/api/admin/agents/agt-1",
    );
    expect(JSON.parse(String(patchInit?.body))).toEqual({
      name: "作业批改助手",
      modelConfigId: "cfg-1",
      memoryEnabled: true,
    });
  });

  it("confirmPresetUpdate 未绑模型被保存门拦截:留弹窗呈模型绑定提示,配置不变", async () => {
    stubContractFetch({
      "/api/admin/preset-agents": {
        ok: true,
        data: { presets: [PRESET_VIEW] },
      },
      "PATCH /api/admin/agents/agt-1": {
        ok: false,
        error: API_ERROR.INVALID_INPUT,
        fieldErrors: { modelConfigId: "admin.error.modelConfigRequired" },
      },
    });
    const unbound = { ...PRESET_AGENT, modelConfigId: undefined };
    useAdminAgentsStore.setState({
      agents: [unbound],
      selectedId: "agt-1",
      draft: unbound,
      pendingPresetUpdate: true,
    });

    await useAdminAgentsStore.getState().confirmPresetUpdate();

    const state = useAdminAgentsStore.getState();
    expect(state.presetUpdating).toBe(false);
    expect(state.presetUpdateError).toBe("modelMissing");
    expect(state.pendingPresetUpdate).toBe(true);
    expect(state.agents).toEqual([unbound]);
    expect(state.draft).toEqual(unbound);
  });

  it("confirmPresetUpdate 下游失败:留弹窗呈失败态,清单与草稿不写回", async () => {
    stubContractFetch({
      "/api/admin/preset-agents": {
        ok: true,
        data: { presets: [PRESET_VIEW] },
      },
      "PATCH /api/admin/agents/agt-1": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.setState({
      agents: [PRESET_AGENT],
      selectedId: "agt-1",
      draft: PRESET_AGENT,
      pendingPresetUpdate: true,
    });

    await useAdminAgentsStore.getState().confirmPresetUpdate();

    const state = useAdminAgentsStore.getState();
    expect(state.presetUpdating).toBe(false);
    expect(state.presetUpdateError).toBe("failed");
    expect(state.pendingPresetUpdate).toBe(true);
    expect(state.agents).toEqual([PRESET_AGENT]);
    expect(state.draft).toEqual(PRESET_AGENT);
  });

  it("confirmPresetUpdate 定义条目缺失:不报错、关闭弹窗并刷新清单(不提交)", async () => {
    const refreshed = { ...PRESET_AGENT, presetUpdateAvailable: false };
    const fetchMock = stubContractFetch({
      "/api/admin/preset-agents": {
        ok: true,
        data: { presets: [] },
      },
      "/api/admin/agents": { ok: true, data: [refreshed] },
    });
    useAdminAgentsStore.setState({
      agents: [PRESET_AGENT],
      selectedId: "agt-1",
      draft: PRESET_AGENT,
      pendingPresetUpdate: true,
    });

    const result = await useAdminAgentsStore.getState().confirmPresetUpdate();

    expect(result).toBeNull();
    const state = useAdminAgentsStore.getState();
    expect(state.pendingPresetUpdate).toBe(false);
    expect(state.presetUpdateError).toBeNull();
    expect(state.agents).toEqual([refreshed]);
    const patchCalls = fetchMock.mock.calls.filter(
      ([, init]) => init?.method === "PATCH",
    );
    expect(patchCalls).toHaveLength(0);
  });
});

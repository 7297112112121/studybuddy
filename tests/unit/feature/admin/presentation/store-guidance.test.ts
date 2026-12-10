/**
 * admin store 引导配置编排测试(fetch 全桩):装载回显(baseline/草稿同步
 * 写)、失败置位不写草稿、草稿写回、提交门(启用未填不发请求)、保存链
 * 集成(agent 更新成功后链式提交引导配置,失败仅置 saveError)与放弃还原;
 * 表单呈现不归本 store。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR, type ApiResult } from "@/config/error";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import { useAdminAgentsStore } from "@/feature/admin/presentation/store";

function contractBody(payload: ApiResult<unknown> | { ok: true }): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** 按 URL+方法桩契约端点。 */
function stubContractFetch(
  byKey: Record<string, ApiResult<unknown> | { ok: true }> = {},
) {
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
  useAdminAgentsStore.setState(useAdminAgentsStore.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const AGENT_VIEW = {
  id: "agt-g1",
  name: "示例角色",
  systemPrompt: "提示词",
  createdAt: "2026-12-10T10:00:00",
  editable: true,
  chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
  modelConfigId: "cfg-1",
  published: true,
};

async function seedSelectedAgent(): Promise<void> {
  stubContractFetch({
    "GET /api/admin/agents": { ok: true, data: [AGENT_VIEW] },
  });
  await useAdminAgentsStore.getState().loadAgents();
  useAdminAgentsStore.getState().selectAgent("agt-g1");
}

describe("admin store 引导配置编排", () => {
  it("loadAgentGuidance:配置写入 baseline 与草稿(回显真源)", async () => {
    await seedSelectedAgent();
    const fetchMock = stubContractFetch({
      "GET /api/admin/agents/agt-g1/guidance": {
        ok: true,
        data: { proactiveOnboarding: true, openingPrompt: "欢迎语" },
      },
    });

    const result = await useAdminAgentsStore
      .getState()
      .loadAgentGuidance("agt-g1");

    expect(result?.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const { guidanceBaseline, guidanceDraft } = useAdminAgentsStore.getState();
    expect(guidanceBaseline).toEqual({
      proactiveOnboarding: true,
      openingPrompt: "欢迎语",
    });
    expect(guidanceDraft).toEqual(guidanceBaseline);
  });

  it("loadAgentGuidance:失败置 error 标记且草稿不写", async () => {
    await seedSelectedAgent();
    stubContractFetch({
      "GET /api/admin/agents/agt-g1/guidance": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });

    const result = await useAdminAgentsStore
      .getState()
      .loadAgentGuidance("agt-g1");

    expect(result?.ok).toBe(false);
    expect(useAdminAgentsStore.getState().guidanceLoadError).toBe(true);
    expect(useAdminAgentsStore.getState().guidanceDraft).toBeNull();
  });

  it("setGuidanceDraft:整对象写回草稿,baseline 不动", async () => {
    await seedSelectedAgent();
    stubContractFetch({
      "GET /api/admin/agents/agt-g1/guidance": {
        ok: true,
        data: { proactiveOnboarding: true, openingPrompt: "欢迎语" },
      },
    });
    await useAdminAgentsStore.getState().loadAgentGuidance("agt-g1");

    useAdminAgentsStore.getState().setGuidanceDraft({
      proactiveOnboarding: false,
      openingPrompt: null,
    });

    expect(
      useAdminAgentsStore.getState().guidanceDraft?.proactiveOnboarding,
    ).toBe(false);
    expect(
      useAdminAgentsStore.getState().guidanceBaseline?.proactiveOnboarding,
    ).toBe(true);
  });

  it("persistAgentGuidance:启用态提交携提示词;关闭态仅提交开关", async () => {
    await seedSelectedAgent();
    const fetchMock = stubContractFetch();

    useAdminAgentsStore.getState().setGuidanceDraft({
      proactiveOnboarding: true,
      openingPrompt: "你好,想扮演哪个职位?",
    });
    await useAdminAgentsStore.getState().persistAgentGuidance("agt-g1");

    const guidanceCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith("/guidance") && init?.method === "PUT",
    );
    expect(JSON.parse(String(guidanceCalls[0]?.[1]?.body))).toEqual({
      proactiveOnboarding: true,
      openingPrompt: "你好,想扮演哪个职位?",
    });

    useAdminAgentsStore.getState().setGuidanceDraft({
      proactiveOnboarding: false,
      openingPrompt: null,
    });
    await useAdminAgentsStore.getState().persistAgentGuidance("agt-g1");

    const disabledBody = JSON.parse(
      String(
        fetchMock.mock.calls.filter(
          ([url, init]) =>
            String(url).endsWith("/guidance") && init?.method === "PUT",
        )[1]?.[1]?.body,
      ),
    );
    expect(disabledBody).toEqual({ proactiveOnboarding: false });
  });

  it("persistAgentGuidance:启用未填提示词走提交门拦截,不发请求", async () => {
    await seedSelectedAgent();
    const fetchMock = stubContractFetch();

    useAdminAgentsStore.getState().setGuidanceDraft({
      proactiveOnboarding: true,
      openingPrompt: null,
    });
    await useAdminAgentsStore.getState().persistAgentGuidance("agt-g1");

    const guidancePutCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith("/guidance") && init?.method === "PUT",
    );
    expect(guidancePutCalls).toHaveLength(0);
    expect(useAdminAgentsStore.getState().guidanceFieldErrors).toEqual([
      "openingPrompt",
    ]);
  });

  it("saveDraft:agent 更新成功后链式提交引导配置;引导失败仅置 saveError 不掩盖保存", async () => {
    await seedSelectedAgent();
    const fetchMock = stubContractFetch({
      "PATCH /api/admin/agents/agt-g1": { ok: true, data: AGENT_VIEW },
      "PUT /api/admin/agents/agt-g1/guidance": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useAdminAgentsStore.getState().setGuidanceDraft({
      proactiveOnboarding: true,
      openingPrompt: "欢迎语",
    });

    const result = await useAdminAgentsStore.getState().saveDraft();

    expect(result?.ok).toBe(true);
    const guidancePut = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith("/guidance") && init?.method === "PUT",
    );
    expect(guidancePut).toHaveLength(1);
    expect(useAdminAgentsStore.getState().saveError).toBe(true);
  });

  it("discardDraft:草稿还原为 baseline,校验错误清空", async () => {
    await seedSelectedAgent();
    await useAdminAgentsStore.getState().loadAgentGuidance("agt-g1");
    stubContractFetch();

    useAdminAgentsStore.getState().setGuidanceDraft({
      proactiveOnboarding: false,
      openingPrompt: null,
    });
    useAdminAgentsStore.getState().discardDraft();

    expect(useAdminAgentsStore.getState().guidanceDraft).toEqual(
      useAdminAgentsStore.getState().guidanceBaseline,
    );
    expect(useAdminAgentsStore.getState().guidanceFieldErrors).toEqual([]);
  });
});

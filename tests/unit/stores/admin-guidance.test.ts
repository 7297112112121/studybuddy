/**
 * admin store 引导配置编排测试(fetch 全桩):装载回显(baseline/草稿同步
 * 写)、失败置位不写草稿、草稿写回、提交门(启用未填不发请求)、保存链
 * 集成(agent 更新成功后链式提交引导配置,失败仅置 saveError)与放弃还原;
 * 表单呈现不归本 store。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR, type ApiResult } from "@/config/error";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import { useAdminStore } from "@/stores/admin";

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
  useAdminStore.setState(useAdminStore.getInitialState(), true);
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
  await useAdminStore.getState().loadAgents();
  useAdminStore.getState().selectAgent("agt-g1");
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

    const result = await useAdminStore.getState().loadAgentGuidance("agt-g1");

    expect(result?.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const { guidanceBaseline, guidanceDraft } = useAdminStore.getState();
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

    const result = await useAdminStore.getState().loadAgentGuidance("agt-g1");

    expect(result?.ok).toBe(false);
    expect(useAdminStore.getState().guidanceLoadError).toBe(true);
    expect(useAdminStore.getState().guidanceDraft).toBeNull();
  });

  it("setGuidanceDraft:整对象写回草稿,baseline 不动", async () => {
    await seedSelectedAgent();
    stubContractFetch({
      "GET /api/admin/agents/agt-g1/guidance": {
        ok: true,
        data: { proactiveOnboarding: true, openingPrompt: "欢迎语" },
      },
    });
    await useAdminStore.getState().loadAgentGuidance("agt-g1");

    useAdminStore.getState().setGuidanceDraft({
      proactiveOnboarding: false,
      openingPrompt: null,
    });

    expect(useAdminStore.getState().guidanceDraft?.proactiveOnboarding).toBe(
      false,
    );
    expect(useAdminStore.getState().guidanceBaseline?.proactiveOnboarding).toBe(
      true,
    );
  });

  it("persistAgentGuidance:启用态提交携提示词;关闭态仅提交开关", async () => {
    await seedSelectedAgent();
    const fetchMock = stubContractFetch();

    useAdminStore.getState().setGuidanceDraft({
      proactiveOnboarding: true,
      openingPrompt: "你好,想扮演哪个职位?",
    });
    await useAdminStore.getState().persistAgentGuidance("agt-g1");

    const guidanceCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith("/guidance") && init?.method === "PUT",
    );
    expect(JSON.parse(String(guidanceCalls[0]?.[1]?.body))).toEqual({
      proactiveOnboarding: true,
      openingPrompt: "你好,想扮演哪个职位?",
    });

    useAdminStore.getState().setGuidanceDraft({
      proactiveOnboarding: false,
      openingPrompt: null,
    });
    await useAdminStore.getState().persistAgentGuidance("agt-g1");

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

    useAdminStore.getState().setGuidanceDraft({
      proactiveOnboarding: true,
      openingPrompt: null,
    });
    await useAdminStore.getState().persistAgentGuidance("agt-g1");

    const guidancePutCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith("/guidance") && init?.method === "PUT",
    );
    expect(guidancePutCalls).toHaveLength(0);
    expect(useAdminStore.getState().guidanceFieldErrors).toEqual([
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
    useAdminStore.getState().setGuidanceDraft({
      proactiveOnboarding: true,
      openingPrompt: "欢迎语",
    });

    const result = await useAdminStore.getState().saveDraft();

    expect(result?.ok).toBe(true);
    const guidancePut = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith("/guidance") && init?.method === "PUT",
    );
    expect(guidancePut).toHaveLength(1);
    expect(useAdminStore.getState().saveError).toBe(true);
  });

  it("discardDraft:草稿还原为 baseline,校验错误清空", async () => {
    await seedSelectedAgent();
    await useAdminStore.getState().loadAgentGuidance("agt-g1");
    stubContractFetch();

    useAdminStore.getState().setGuidanceDraft({
      proactiveOnboarding: false,
      openingPrompt: null,
    });
    useAdminStore.getState().discardDraft();

    expect(useAdminStore.getState().guidanceDraft).toEqual(
      useAdminStore.getState().guidanceBaseline,
    );
    expect(useAdminStore.getState().guidanceFieldErrors).toEqual([]);
  });
});

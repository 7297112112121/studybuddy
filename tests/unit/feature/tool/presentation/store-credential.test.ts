/**
 * tool store 联网搜索密钥保存编排单测(AXY-58):fetch 全桩(vi.stubGlobal),
 * 断言首次提交门拦截、保存成功载荷与状态收口、失败态置位、成功重载清单。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AiErrorCode } from "@/share/ai/error";
import { API_ERROR, type ApiErrorCode, type ApiResult } from "@/config/error";
import {
  TOOL_GROUP_WEB_SEARCH,
  type AdminToolView,
} from "@/feature/tool/validation";
import { useToolStore } from "@/feature/tool/presentation/store";

type StubPayload =
  ApiResult<unknown, ApiErrorCode | AiErrorCode> | { ok: true };

function contractBody(payload: StubPayload): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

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

function webSearchTool(hasCredential: boolean): AdminToolView {
  return {
    id: "tool-web",
    category: "internal",
    key: "web_search",
    name: "技术资料搜索",
    description: "联网搜索",
    enabled: true,
    toolGroupKey: TOOL_GROUP_WEB_SEARCH,
    isTeamDeveloped: false,
    connectionConfig: null,
    hasCredential,
    createdAt: "2026-12-20T10:00:00",
    updatedAt: "2026-12-20T10:00:00",
  };
}

beforeEach(() => {
  useToolStore.setState(useToolStore.getInitialState(), true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saveToolCredential 保存编排", () => {
  it("首次配置:提交 apiKey 载荷、清空草稿并重载清单", async () => {
    const updated = webSearchTool(true);
    const fetchMock = stubContractFetch({
      "PATCH /api/admin/tools/tool-web": { ok: true, data: updated },
      "GET /api/admin/tools": { ok: true, data: [updated] },
    });
    useToolStore.setState({
      tools: [webSearchTool(false)],
      selectedToolId: "tool-web",
      toolCredentialApiKey: "sk-test",
    });

    const result = await useToolStore.getState().saveToolCredential();

    expect(result).toEqual({ ok: true, data: updated });
    const patch = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "PATCH",
    );
    expect(patch?.[0]).toBe("/api/admin/tools/tool-web");
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ apiKey: "sk-test" });
    const state = useToolStore.getState();
    expect(state.toolCredentialSaving).toBe(false);
    expect(state.toolCredentialSaveError).toBe(false);
    expect(state.toolCredentialFieldErrors).toEqual([]);
    expect(state.toolCredentialApiKey).toBe("");
  });

  it("首次配置留空:提交门拦截置字段错误且不发请求", async () => {
    const fetchMock = stubContractFetch();
    useToolStore.setState({
      tools: [webSearchTool(false)],
      selectedToolId: "tool-web",
      toolCredentialApiKey: "   ",
    });

    const result = await useToolStore.getState().saveToolCredential();

    expect(result).toBeNull();
    expect(useToolStore.getState().toolCredentialFieldErrors).toEqual([
      "apiKey",
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("保存失败:置 saveError 并复位保存中标记", async () => {
    stubContractFetch({
      "PATCH /api/admin/tools/tool-web": {
        ok: false,
        error: API_ERROR.SAVE_FAILED,
      },
    });
    useToolStore.setState({
      tools: [webSearchTool(false)],
      selectedToolId: "tool-web",
      toolCredentialApiKey: "sk-test",
    });

    const result = await useToolStore.getState().saveToolCredential();

    expect(result).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
    const state = useToolStore.getState();
    expect(state.toolCredentialSaving).toBe(false);
    expect(state.toolCredentialSaveError).toBe(true);
  });
});

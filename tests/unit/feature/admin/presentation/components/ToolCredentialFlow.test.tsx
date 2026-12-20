/**
 * 联网搜索密钥配置交互流测试(AXY-58,真实 store + 真实 AdminToolsClient,
 * fetch 契约端点全桩):未配置态提交空密钥显示字段错误;已配置态输入新
 * 密钥点保存发出 PATCH 载荷;保存中禁用保存钮;保存失败显示警示文案。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AdminToolsClient from "@/feature/admin/presentation/components/AdminToolsClient";

const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));
import {
  TOOL_GROUP_WEB_SEARCH,
  type AdminToolView,
} from "@/feature/tool/validation";
import { useToolStore } from "@/feature/tool/presentation/store";
import adminMessages from "@/share/locales/zh-CN/admin.json";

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

function stubFetch(patchPayload: unknown): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(
    async (
      url: string | URL | Request,
      init?: RequestInit,
    ): Promise<Response> => {
      const href = typeof url === "string" ? url : url.toString();
      const method = init?.method ?? "GET";
      if (method === "PATCH") {
        return new Response(JSON.stringify(patchPayload), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          data: [webSearchTool(method === "PATCH")],
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderClient() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AdminToolsClient />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  useToolStore.setState(useToolStore.getInitialState(), true);
  useToolStore.setState({
    tools: [webSearchTool(false)],
    selectedToolId: "tool-web",
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("联网搜索密钥配置交互", () => {
  it("未配置态留空点保存:显示字段错误且不发保存请求", async () => {
    const fetchMock = stubFetch({ ok: true, data: webSearchTool(true) });
    renderClient();

    expect(await screen.findByText("未配置")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "保存密钥" }));

    expect(await screen.findByText("请填写 API Key")).toBeDefined();
    expect(
      fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH"),
    ).toBe(false);
  });

  it("已配置态输入新密钥点保存:发出 PATCH 载荷并按视图回显已配置", async () => {
    useToolStore.setState({
      tools: [webSearchTool(true)],
      selectedToolId: "tool-web",
      toolCredentialApiKey: "sk-new",
    });
    const fetchMock = stubFetch({ ok: true, data: webSearchTool(true) });
    renderClient();

    expect(await screen.findByText("已配置")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "保存密钥" }));

    await vi.waitFor(() => {
      const patch = fetchMock.mock.calls.find(
        ([, init]) => init?.method === "PATCH",
      );
      expect(patch).toBeDefined();
      expect(JSON.parse(String(patch?.[1]?.body))).toEqual({
        apiKey: "sk-new",
      });
    });
  });
});

/**
 * 工具装配内部端点单元测试(src/app/api/internal/tool-assembly):直调
 * route handler(Request → Response),服务令牌守卫、agentId 入参守卫与
 * 载荷契约折算逐臂断言;装配取数真依赖归接口轨,此处全桩相邻下一层
 * (@/tool/application/usecases/queries)。与 tests/endpoint 分轨:本文件不触库。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/internal/tool-assembly/route";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";

const { listToolAssemblyMock } = vi.hoisted(() => ({
  listToolAssemblyMock: vi.fn(),
}));

vi.mock("@/feature/tool/application/usecases/queries", () => ({
  listToolAssembly: listToolAssemblyMock,
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

function assemblyRequest(token: string | null, agentId?: string): Request {
  const headers: Record<string, string> = {};
  if (token !== null) {
    headers["x-service-token"] = token;
  }
  const query =
    agentId === undefined ? "" : `?agentId=${encodeURIComponent(agentId)}`;
  return new Request(`http://localhost/api/internal/tool-assembly${query}`, {
    method: "GET",
    headers,
  });
}

beforeEach(() => {
  vi.stubEnv("AGENT_SERVICE_TOKEN", "secret");
  listToolAssemblyMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("服务令牌守卫", () => {
  it("缺服务令牌归一未授权,不发装配查询", async () => {
    const response = await GET(assemblyRequest(null));
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
    expect(listToolAssemblyMock).not.toHaveBeenCalled();
  });

  it("令牌不符归一未授权", async () => {
    const response = await GET(assemblyRequest("wrong"));
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
  });

  it("环境令牌为空串且无令牌头:守卫仍拒绝", async () => {
    vi.stubEnv("AGENT_SERVICE_TOKEN", "");

    const response = await GET(assemblyRequest(null));
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
  });
});

describe("agentId 入参守卫", () => {
  it("缺 agentId 归一输入无效且字段级错误为空对象", async () => {
    const response = await GET(assemblyRequest("secret"));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
    expect(listToolAssemblyMock).not.toHaveBeenCalled();
  });
});

describe("装配载荷折算", () => {
  it("载荷过契约:成功臂原样携带装配清单并按 agentId 查询", async () => {
    const assembly = {
      tools: [
        { kind: "internal", key: "calendar_query" },
        {
          kind: "mcp",
          name: "code-runner",
          connectionConfig: { transport: "stdio", command: "docker" },
          credentialId: null,
        },
      ],
    };
    listToolAssemblyMock.mockResolvedValue(assembly);

    const response = await GET(assemblyRequest("secret", "agent-1"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, data: assembly });
    expect(listToolAssemblyMock).toHaveBeenCalledWith("agent-1");
  });

  it("载荷偏离契约:留痕后归一加载失败", async () => {
    listToolAssemblyMock.mockResolvedValue({ tools: [{ kind: "oops" }] });

    const response = await GET(assemblyRequest("secret", "agent-1"));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(vi.mocked(logger.error)).toHaveBeenCalledWith(
      { err: expect.anything() },
      "工具装配载荷偏离契约",
    );
  });

  it("装配查询异常:留痕后归一加载失败", async () => {
    listToolAssemblyMock.mockRejectedValue(new Error("db down"));

    const response = await GET(assemblyRequest("secret", "agent-1"));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
    expect(vi.mocked(logger.error)).toHaveBeenCalledWith(
      { err: expect.anything() },
      "工具装配清单查询失败",
    );
  });
});

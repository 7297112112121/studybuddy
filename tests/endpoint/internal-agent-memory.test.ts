/**
 * /api/internal/agent-memory 服务级内部读端点接口测试：直接调用 route
 * handler；查询编排桩接（query 读路径），证服务令牌守卫、入参复验与
 * 载荷契约折算。预期运行结果：新行为用例红（route 为骨架占位），等待
 * 实现落地。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queriesMocks } = vi.hoisted(() => ({
  queriesMocks: {
    readAgentMemoryEnabled: vi.fn(),
  },
}));

vi.mock(
  "@/feature/agent-publish/application/usecases/queries",
  () => queriesMocks,
);

import { API_ERROR } from "@/config/error";
import { GET } from "@/app/api/internal/agent-memory/route";
import { API_ROUTES } from "@/config/routes";

const ORIGIN = "http://localhost";
const TOKEN_ENV = process.env.AGENT_SERVICE_TOKEN;

beforeEach(() => {
  queriesMocks.readAgentMemoryEnabled.mockReset();
});

afterEach(() => {
  if (TOKEN_ENV === undefined) {
    delete process.env.AGENT_SERVICE_TOKEN;
  } else {
    process.env.AGENT_SERVICE_TOKEN = TOKEN_ENV;
  }
});

function memoryRequest(token: string | null, agentId?: string): Request {
  const headers: Record<string, string> = {};
  if (token !== null) {
    headers["x-service-token"] = token;
  }
  const query =
    agentId === undefined ? "" : `?agentId=${encodeURIComponent(agentId)}`;
  return new Request(`${ORIGIN}${API_ROUTES.internalAgentMemory}${query}`, {
    method: "GET",
    headers,
  });
}

describe("服务令牌守卫", () => {
  it("缺失服务令牌归一未授权(UNAUTHORIZED)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";

    const response = await GET(memoryRequest(null, "agent-1"));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
    expect(queriesMocks.readAgentMemoryEnabled).not.toHaveBeenCalled();
  });

  it("服务令牌不符归一未授权(UNAUTHORIZED)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";

    const response = await GET(memoryRequest("wrong", "agent-1"));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
    expect(queriesMocks.readAgentMemoryEnabled).not.toHaveBeenCalled();
  });
});

describe("入参复验", () => {
  it("缺 agentId 归一输入无效(INVALID_INPUT)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";

    const response = await GET(memoryRequest("secret"));
    const body = await response.json();

    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
    expect(queriesMocks.readAgentMemoryEnabled).not.toHaveBeenCalled();
  });
});

describe("载荷契约与查询异常", () => {
  it("开启记忆的 agent 返回 memoryEnabled 为 true", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";
    queriesMocks.readAgentMemoryEnabled.mockResolvedValue(true);

    const response = await GET(memoryRequest("secret", "agent-1"));
    const body = await response.json();

    expect(body).toEqual({ ok: true, data: { memoryEnabled: true } });
    expect(queriesMocks.readAgentMemoryEnabled).toHaveBeenCalledWith("agent-1");
  });

  it("关闭或缺行 agent 返回 memoryEnabled 为 false", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";
    queriesMocks.readAgentMemoryEnabled.mockResolvedValue(false);

    const response = await GET(memoryRequest("secret", "agent-2"));
    const body = await response.json();

    expect(body).toEqual({ ok: true, data: { memoryEnabled: false } });
  });

  it("查询返回偏离契约载荷归一加载失败(LOAD_FAILED)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";
    queriesMocks.readAgentMemoryEnabled.mockResolvedValue("yes" as never);

    const response = await GET(memoryRequest("secret", "agent-1"));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
  });

  it("查询异常归一加载失败(LOAD_FAILED)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";
    queriesMocks.readAgentMemoryEnabled.mockRejectedValue(new Error("db down"));

    const response = await GET(memoryRequest("secret", "agent-1"));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
  });
});

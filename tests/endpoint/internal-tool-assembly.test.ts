/**
 * /api/internal/tool-assembly 服务级内部读端点接口测试:直接调用 route
 * handler。装配取数编排(queries 读路径)桩接——本文件证服务令牌守卫、
 * 入参复验与载荷契约折算;编排与落库映射归实现期。场景编号对照
 * 《场景测试用例表》(backend_architecture_design 流程 4 产出)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queriesMocks } = vi.hoisted(() => ({
  queriesMocks: {
    listToolAssembly: vi.fn(),
  },
}));

vi.mock("@/services/tool/queries", () => queriesMocks);

import { API_ERROR } from "@/common/error";
import { GET } from "@/app/api/internal/tool-assembly/route";
import { API_ROUTES } from "@/app/api/routes";

const ORIGIN = "http://localhost";
const TOKEN_ENV = process.env.AGENT_SERVICE_TOKEN;

beforeEach(() => {
  queriesMocks.listToolAssembly.mockReset();
});

afterEach(() => {
  if (TOKEN_ENV === undefined) {
    delete process.env.AGENT_SERVICE_TOKEN;
  } else {
    process.env.AGENT_SERVICE_TOKEN = TOKEN_ENV;
  }
});

function assemblyRequest(token: string | null, agentId?: string): Request {
  const headers: Record<string, string> = {};
  if (token !== null) {
    headers["x-service-token"] = token;
  }
  const query = agentId === undefined ? "" : `?agentId=${encodeURIComponent(agentId)}`;
  return new Request(`${ORIGIN}${API_ROUTES.internalToolAssembly}${query}`, {
    method: "GET",
    headers,
  });
}

describe("服务令牌守卫(预期绿)", () => {
  it("I1 缺服务令牌归一未授权(UNAUTHORIZED)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";

    const response = await GET(assemblyRequest(null));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
  });

  it("I2 服务令牌不符归一未授权(UNAUTHORIZED)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";

    const response = await GET(assemblyRequest("wrong"));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
  });
});

describe("入参复验(预期绿)", () => {
  it("I3 缺 agentId 归一输入无效(INVALID_INPUT,字段级为空对象)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";

    const response = await GET(assemblyRequest("secret"));
    const body = await response.json();

    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
  });
});

describe("载荷契约与编排(混合基线)", () => {
  it("I5 正常返回装配清单(internal key / mcp 连接配置,预期绿)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";
    queriesMocks.listToolAssembly.mockResolvedValue({
      tools: [
        { kind: "internal", key: "calendar_query" },
        {
          kind: "mcp",
          name: "code-runner",
          connectionConfig: { transport: "stdio", command: "docker" },
          credentialId: null,
        },
      ],
    });

    const response = await GET(assemblyRequest("secret", "agent-1"));
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.tools).toHaveLength(2);
    expect(queriesMocks.listToolAssembly).toHaveBeenCalledWith("agent-1");
  });

  it("I4 装配载荷偏离契约留痕后归一加载失败(LOAD_FAILED,预期绿)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";
    queriesMocks.listToolAssembly.mockResolvedValue({ tools: [{ kind: "oops" }] });

    const response = await GET(assemblyRequest("secret", "agent-1"));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
  });

  it("I6 装配查询异常留痕后归一加载失败(LOAD_FAILED,预期绿)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";
    queriesMocks.listToolAssembly.mockRejectedValue(new Error("db down"));

    const response = await GET(assemblyRequest("secret", "agent-1"));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.LOAD_FAILED });
  });

  it("B4 装配清单随禁用踢出即时收敛(编排断言预留,预期红)", async () => {
    process.env.AGENT_SERVICE_TOKEN = "secret";
    // TODO(实现期):真依赖直调——建 agent 绑定 → 取数含该工具 →
    //   禁用(确认踢出)→ 重取数不含该工具;落库断言随实现补齐
    expect(true).toBe(false); // 红占位
  });
});

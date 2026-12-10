/**
 * 平台 agent 属主内部端点测试(src/app/api/internal/agent-owners):
 * 服务令牌守卫(handler 内自守卫)与属主清单载荷接线;属主查询真依赖
 * 归接口轨,此处全桩相邻下一层(auth/queries)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/internal/agent-owners/route";
import { listAdminUserIds } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";

vi.mock("@/feature/auth/application/usecases/queries", () => ({
  listAdminUserIds: vi.fn(),
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

function requestWithToken(token: string): Request {
  return new Request("http://localhost/api/internal/agent-owners", {
    headers: token === "" ? {} : { "x-service-token": token },
  });
}

beforeEach(() => {
  vi.stubEnv("AGENT_SERVICE_TOKEN", "service-token");
  vi.mocked(logger.error).mockClear();
  vi.mocked(listAdminUserIds).mockReset();
});

describe("GET /api/internal/agent-owners", () => {
  it("令牌缺失或不符 → 未授权,不发属主查询", async () => {
    const missing = await GET(requestWithToken(""));
    const wrong = await GET(requestWithToken("wrong-token"));

    expect(missing.status).toBe(401);
    expect(wrong.status).toBe(401);
    await expect(missing.json()).resolves.toMatchObject({
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
    });
    expect(listAdminUserIds).not.toHaveBeenCalled();
  });

  it("令牌符合 → ok 臂携带属主 id 清单", async () => {
    vi.mocked(listAdminUserIds).mockResolvedValue(["admin-1", "admin-2"]);

    const response = await GET(requestWithToken("service-token"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      data: { ownerIds: ["admin-1", "admin-2"] },
    });
  });

  it("属主查询异常 → 留痕后归一加载失败", async () => {
    vi.mocked(listAdminUserIds).mockRejectedValue(new Error("db down"));

    const response = await GET(requestWithToken("service-token"));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: API_ERROR.LOAD_FAILED,
    });
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});

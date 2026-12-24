/**
 * PATCH /api/admin/tools/[id] 联网搜索密钥分支 route 单测(AXY-58):
 * 管理员会话 + apiKey 载荷经 route 壳转 saveToolCredential,会话 cookie
 * 透传凭据写链;动态 id、管理员 id 透传服务层;响应统一信封。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, queriesMocks, agentClientMocks } = vi.hoisted(
  () => ({
    getCurrentSessionMock: vi.fn(),
    queriesMocks: {
      findToolById: vi.fn(),
      rowToView: vi.fn(),
    },
    agentClientMocks: {
      adminListAgents: vi.fn(),
      adminCreateCredential: vi.fn(),
      adminUpdateCredential: vi.fn(),
    },
  }),
);

vi.mock("@/feature/auth", () => ({ getCurrentSession: getCurrentSessionMock }));
vi.mock("@/feature/tool/application/usecases/queries", () => queriesMocks);
vi.mock("@/share/ai/agent-client", () => agentClientMocks);
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock("@/config/db", () => ({
  db: { update: vi.fn() },
}));

import { PATCH } from "@/app/api/admin/tools/[id]/route";
import { db } from "@/config/db";
import { apiAdminTool } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import {
  TOOL_GROUP_WEB_SEARCH,
  type AdminToolView,
} from "@/feature/tool/validation";

const ORIGIN = "http://localhost";
const updateMock = vi.mocked(db.update);

const CREDENTIAL_VIEW: AdminToolView = {
  id: "tool-1",
  category: "internal",
  key: "web_search",
  name: "技术资料搜索",
  description: "联网搜索",
  enabled: true,
  toolGroupKey: TOOL_GROUP_WEB_SEARCH,
  isTeamDeveloped: false,
  connectionConfig: null,
  hasCredential: true,
  createdAt: "2026-12-20T10:00:00",
  updatedAt: "2026-12-20T10:00:00",
};

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  queriesMocks.findToolById.mockReset();
  queriesMocks.rowToView.mockReset();
  agentClientMocks.adminCreateCredential.mockReset();
  agentClientMocks.adminUpdateCredential.mockReset();
  updateMock.mockReset();
  const session: AuthSession = {
    user: {
      id: "admin-1",
      name: "管理员",
      username: "admin",
      role: ADMIN_ROLE,
    },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
  queriesMocks.findToolById.mockResolvedValue({
    id: "tool-1",
    category: "internal",
    key: "web_search",
    name: "技术资料搜索",
    description: "联网搜索",
    enabled: true,
    toolGroupKey: TOOL_GROUP_WEB_SEARCH,
    isTeamDeveloped: false,
    connectionConfig: null,
    credentialId: null,
    ownerId: "system",
    createdAt: new Date("2026-12-20T10:00:00Z"),
    updatedAt: new Date("2026-12-20T10:00:00Z"),
  });
  queriesMocks.rowToView.mockReturnValue(CREDENTIAL_VIEW);
  agentClientMocks.adminCreateCredential.mockResolvedValue({ id: "cred-new" });
  updateMock.mockReturnValue({
    set: () => ({
      where: () => ({
        returning: () => Promise.resolve([{ id: "tool-1" }]),
      }),
    }),
  } as never);
});

function credentialRequest(): Request {
  return new Request(`${ORIGIN}${apiAdminTool("tool-1")}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      cookie: "session-cookie",
    },
    body: JSON.stringify({ apiKey: "sk-test" }),
  });
}

describe("PATCH 联网搜索密钥分支", () => {
  it("apiKey 载荷走密钥保存链并透传管理员 id 与会话 cookie", async () => {
    const response = await PATCH(credentialRequest(), {
      params: Promise.resolve({ id: "tool-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, data: CREDENTIAL_VIEW });
    expect(agentClientMocks.adminCreateCredential).toHaveBeenCalledWith(
      {
        type: "deepseek_credential",
        name: "联网搜索",
        apiKey: "sk-test",
      },
      "session-cookie",
    );
  });
});

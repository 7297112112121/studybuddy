/**
 * 联网搜索工具密钥保存服务单测(AXY-58):桩接相邻层(db、queries、
 * agent-client 框架凭据写链、logger),证注册/更新/留空保留/非法工具/
 * 密钥缺失与下游失败不改工具行。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  adminCreateCredential,
  adminUpdateCredential,
} from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { db } from "@/config/db";
import { ApiError, API_ERROR } from "@/config/error";
import { tool } from "@/db/schema";
import {
  findToolById,
  rowToView,
} from "@/feature/tool/application/usecases/queries";
import { saveToolCredential } from "@/feature/tool/application/usecases/service";
import {
  TOOL_GROUP_WEB_SEARCH,
  type AdminToolView,
} from "@/feature/tool/validation";

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    update: vi.fn(),
  },
}));
vi.mock("@/feature/tool/application/usecases/queries", () => ({
  findToolById: vi.fn(),
  rowToView: vi.fn(),
}));
vi.mock("@/share/ai/agent-client", () => ({
  adminListAgents: vi.fn(),
  adminCreateCredential: vi.fn(),
  adminUpdateCredential: vi.fn(),
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const updateMock = vi.mocked(db.update);
const findToolByIdMock = vi.mocked(findToolById);
const rowToViewMock = vi.mocked(rowToView);
const adminCreateCredentialMock = vi.mocked(adminCreateCredential);
const adminUpdateCredentialMock = vi.mocked(adminUpdateCredential);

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

function toolRow(
  overrides: Partial<typeof tool.$inferSelect>,
): typeof tool.$inferSelect {
  return {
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
    ...overrides,
  };
}

function stubUpdateReturning(rows: (typeof tool.$inferSelect)[]): {
  setMock: ReturnType<typeof vi.fn>;
} {
  const setMock = vi.fn(() => ({
    where: () => ({
      returning: () => Promise.resolve(rows),
    }),
  }));
  updateMock.mockReturnValue({ set: setMock } as never);
  return { setMock };
}

beforeEach(() => {
  updateMock.mockReset();
  findToolByIdMock.mockReset();
  rowToViewMock.mockReset();
  adminCreateCredentialMock.mockReset();
  adminUpdateCredentialMock.mockReset();
  rowToViewMock.mockReturnValue(CREDENTIAL_VIEW);
});

describe("首次配置联网搜索密钥", () => {
  it("创建框架凭据并回写同组工具行凭据引用与属主", async () => {
    const row = toolRow({ credentialId: null });
    findToolByIdMock.mockResolvedValue(row);
    adminCreateCredentialMock.mockResolvedValue({ id: "cred-new" });
    const { setMock } = stubUpdateReturning([
      toolRow({ credentialId: "cred-new", ownerId: "admin-1" }),
    ]);

    const result = await saveToolCredential(
      "tool-1",
      " sk-test ",
      "admin-1",
      "cookie-1",
    );

    expect(result).toEqual(CREDENTIAL_VIEW);
    expect(adminCreateCredentialMock).toHaveBeenCalledWith(
      {
        type: "deepseek_credential",
        name: "联网搜索",
        apiKey: "sk-test",
      },
      "cookie-1",
    );
    expect(updateMock).toHaveBeenCalledWith(tool);
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({
        credentialId: "cred-new",
        ownerId: "admin-1",
      }),
    );
  });

  it("首次配置留空拒绝输入无效且不创建凭据", async () => {
    findToolByIdMock.mockResolvedValue(toolRow({ credentialId: null }));

    await expect(
      saveToolCredential("tool-1", "   ", "admin-1", "cookie-1"),
    ).rejects.toMatchObject({ code: API_ERROR.INVALID_INPUT });
    expect(adminCreateCredentialMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe("替换已配置密钥", () => {
  it("更新原有框架凭据并回写同组工具行", async () => {
    const row = toolRow({ credentialId: "cred-1" });
    findToolByIdMock.mockResolvedValue(row);
    adminUpdateCredentialMock.mockResolvedValue(undefined);
    const { setMock } = stubUpdateReturning([
      toolRow({ credentialId: "cred-1", ownerId: "admin-1" }),
    ]);

    const result = await saveToolCredential(
      "tool-1",
      "sk-new",
      "admin-1",
      "cookie-1",
    );

    expect(result).toEqual(CREDENTIAL_VIEW);
    expect(adminCreateCredentialMock).not.toHaveBeenCalled();
    expect(adminUpdateCredentialMock).toHaveBeenCalledWith(
      "cred-1",
      {
        type: "deepseek_credential",
        name: "联网搜索",
        apiKey: "sk-new",
      },
      "cookie-1",
    );
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({
        credentialId: "cred-1",
        ownerId: "admin-1",
      }),
    );
  });

  it("已配置留空视为保留旧密钥,不调用凭据写链", async () => {
    const row = toolRow({ credentialId: "cred-1" });
    findToolByIdMock.mockResolvedValue(row);
    rowToViewMock.mockReturnValue(CREDENTIAL_VIEW);

    const result = await saveToolCredential(
      "tool-1",
      "",
      "admin-1",
      "cookie-1",
    );

    expect(result).toEqual(CREDENTIAL_VIEW);
    expect(adminCreateCredentialMock).not.toHaveBeenCalled();
    expect(adminUpdateCredentialMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe("业务状态约束与目标不存在", () => {
  it("非联网搜索工具携带密钥拒绝输入无效", async () => {
    findToolByIdMock.mockResolvedValue(
      toolRow({
        key: "calendar_query",
        toolGroupKey: "calendar_crud",
        credentialId: null,
      }),
    );

    await expect(
      saveToolCredential("tool-1", "sk-test", "admin-1", "cookie-1"),
    ).rejects.toMatchObject({ code: API_ERROR.INVALID_INPUT });
    expect(adminCreateCredentialMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("工具不存在归一缺失码且不创建凭据", async () => {
    findToolByIdMock.mockResolvedValue(undefined);

    await expect(
      saveToolCredential("nope", "sk-test", "admin-1", "cookie-1"),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
    expect(adminCreateCredentialMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe("下游凭据服务失败", () => {
  it("框架凭据创建失败时原样上抛且工具行不动", async () => {
    findToolByIdMock.mockResolvedValue(toolRow({ credentialId: null }));
    adminCreateCredentialMock.mockRejectedValue(
      new ApiError(AI_ERROR.AGENT_MISSING),
    );

    await expect(
      saveToolCredential("tool-1", "sk-test", "admin-1", "cookie-1"),
    ).rejects.toMatchObject({ code: AI_ERROR.AGENT_MISSING });
    expect(updateMock).not.toHaveBeenCalled();
  });
});

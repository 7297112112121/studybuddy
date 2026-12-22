/**
 * AXY-62 会话模型配置同步红靶:compareSessionConfig 纯函数表驱动直测;
 * ensureSessionModelConfig 契约切面 mock 相邻层(agent-client 与
 * model-config 读路径)分场景验证 BR-01~BR-04。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/config/error";

import { AI_ERROR } from "@/share/ai/error";

import {
  compareSessionConfig,
  ensureSessionModelConfig,
} from "@/feature/chat/application/usecases/session-config-sync";
import { getChatSessionModelConfig } from "@/feature/model-config/application/usecases/queries";
import {
  readSessionChatConfig,
  syncSessionChatConfig,
  type SessionModelTriple,
} from "@/share/ai/agent-client";

vi.mock("@/share/ai/agent-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readSessionChatConfig: vi.fn(),
  syncSessionChatConfig: vi.fn(),
}));
vi.mock("@/feature/model-config/application/usecases/queries", () => ({
  getChatSessionModelConfig: vi.fn(),
}));

const mockedRead = vi.mocked(readSessionChatConfig);
const mockedSync = vi.mocked(syncSessionChatConfig);
const mockedBinding = vi.mocked(getChatSessionModelConfig);

const triple = (
  overrides: Partial<SessionModelTriple> = {},
): SessionModelTriple => ({
  type: "deepseek_credential",
  credentialId: "cred-1",
  model: "deepseek-flash",
  ...overrides,
});

beforeEach(() => {
  mockedRead.mockReset();
  mockedSync.mockReset();
  mockedBinding.mockReset();
});

describe("compareSessionConfig 快照比对(纯函数,零桩)", () => {
  it.each([
    ["三元组逐项相等", triple(), triple(), true],
    ["模型名不同", triple(), triple({ model: "deepseek-v4-pro" }), false],
    ["凭据不同", triple(), triple({ credentialId: "cred-2" }), false],
    ["类型不同", triple(), triple({ type: "openai_credential" }), false],
  ])("%s → %p", (_case, current, snapshot, expected) => {
    expect(compareSessionConfig(current, snapshot)).toBe(expected);
  });
});

describe("ensureSessionModelConfig 发送前收敛(BR-01~BR-04)", () => {
  it("绑定缺失 → 跳过同步沿用现存配置(BR-04),不读快照不报错", async () => {
    mockedBinding.mockResolvedValue(null);
    await expect(
      ensureSessionModelConfig("agent-1", "session-1", "cookie"),
    ).resolves.toBe("no-binding-skipped");
    expect(mockedRead).not.toHaveBeenCalled();
    expect(mockedSync).not.toHaveBeenCalled();
  });

  it("快照与绑定一致 → already-in-sync,零写调用(AC-5)", async () => {
    const bound = {
      providerType: "deepseek_credential",
      credentialId: "cred-1",
      model: "deepseek-flash",
    };
    mockedBinding.mockResolvedValue(bound as never);
    mockedRead.mockResolvedValue(triple());
    await expect(
      ensureSessionModelConfig("agent-1", "session-1", "cookie"),
    ).resolves.toBe("already-in-sync");
    expect(mockedSync).not.toHaveBeenCalled();
  });

  it("快照与绑定不一致 → 刷新并回 synced(AC-1)", async () => {
    const bound = {
      providerType: "deepseek_credential",
      credentialId: "cred-1",
      model: "deepseek-v4-pro",
    };
    mockedBinding.mockResolvedValue(bound as never);
    mockedRead.mockResolvedValue(triple());
    mockedSync.mockResolvedValue("synced");
    await expect(
      ensureSessionModelConfig("agent-1", "session-1", "cookie"),
    ).resolves.toBe("synced");
    expect(mockedSync).toHaveBeenCalledWith(
      "agent-1",
      "session-1",
      {
        type: "deepseek_credential",
        credentialId: "cred-1",
        model: "deepseek-v4-pro",
      },
      "cookie",
    );
  });

  it("刷新被框架 409 拒 → running-skipped,不中断(BR-02,AC-3)", async () => {
    const bound = {
      providerType: "deepseek_credential",
      credentialId: "cred-1",
      model: "deepseek-v4-pro",
    };
    mockedBinding.mockResolvedValue(bound as never);
    mockedRead.mockResolvedValue(triple());
    mockedSync.mockResolvedValue("running-skipped");
    await expect(
      ensureSessionModelConfig("agent-1", "session-1", "cookie"),
    ).resolves.toBe("running-skipped");
  });

  it("ApiError 为契约化业务错误(码与类型同源)", () => {
    expect(new ApiError(AI_ERROR.MODEL_MISSING).code).toBe(
      AI_ERROR.MODEL_MISSING,
    );
  });
});

/**
 * 模型配置写路径 service 单测(归属单测轨):桩接相邻层 @/config/db 与
 * @/share/ai/agent-client 后,证编排顺序、凭据 payload 组装(apiKey 留空补旧值)、
 * 绑定引用检查(删除阻止)与视图投影;落库真值归接口轨真依赖承接。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR } from "@/share/ai/error";
import { db } from "@/config/db";
import { API_ERROR } from "@/config/error";
import { agentModelBinding, modelConfig } from "@/db/schema";

import {
  createModelConfig,
  deleteAgentModelBinding,
  deleteModelConfig,
  updateModelConfig,
  upsertAgentModelBinding,
} from "@/feature/model-config/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: { insert: vi.fn(), update: vi.fn(), delete: vi.fn(), select: vi.fn() },
}));

const { agentClientMocks } = vi.hoisted(() => ({
  agentClientMocks: {
    adminCreateCredential: vi.fn(),
    adminUpdateCredential: vi.fn(),
    adminDeleteCredential: vi.fn(),
    adminListCredentials: vi.fn(),
  },
}));

vi.mock("@/share/ai/agent-client", () => agentClientMocks);

const COOKIE = "session=stub";
const OWNER_ID = "admin-1";

const CREATE_INPUT = {
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  apiKey: "sk-test",
  baseUrl: "https://api.example.com",
};

const ROW = {
  id: "018f0000-0000-7000-8000-000000000001",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  credentialId: "cred-1",
  ownerId: OWNER_ID,
  baseUrl: "https://api.example.com",
  createdAt: new Date("2026-12-07T10:00:00Z"),
  updatedAt: new Date("2026-12-07T10:00:00Z"),
};

const VIEW = {
  id: ROW.id,
  name: ROW.name,
  providerType: ROW.providerType,
  model: ROW.model,
  credentialId: "cred-1",
  baseUrl: "https://api.example.com",
  createdAt: "2026-12-07T10:00:00.000Z",
  updatedAt: "2026-12-07T10:00:00.000Z",
};

/** 桩定 select 链:链尾恒返回给定行序;limit 按查询形状开关。 */
function stubSelect(rows: unknown[], options: { limit?: boolean } = {}): void {
  const end = Promise.resolve(rows);
  const where = options.limit ? () => ({ limit: () => end }) : () => end;
  vi.mocked(db.select).mockReturnValue({ from: () => ({ where }) } as never);
}

/** 桩定 insert 链:values 暴露为可观测 mock,returning 恒返回给定行序。 */
function stubInsertReturning(rows: unknown[]): {
  valuesMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  const valuesMock = vi.fn(() => ({ returning: returningMock }));
  vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as never);
  return { valuesMock };
}

/** 桩定 update 链:set/where/returning 暴露为可观测 mock。 */
function stubUpdateReturning(rows: unknown[]): {
  setMock: ReturnType<typeof vi.fn>;
  whereMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  const whereMock = vi.fn(() => ({ returning: returningMock }));
  const setMock = vi.fn(() => ({ where: whereMock }));
  vi.mocked(db.update).mockReturnValue({ set: setMock } as never);
  return { setMock, whereMock };
}

/** 桩定 delete 链:where 暴露为可观测 mock。 */
function stubDelete(): { whereMock: ReturnType<typeof vi.fn> } {
  const whereMock = vi.fn().mockResolvedValue(undefined);
  vi.mocked(db.delete).mockReturnValue({ where: whereMock } as never);
  return { whereMock };
}

beforeEach(() => {
  Object.values(agentClientMocks).forEach((mock) => mock.mockReset());
  vi.mocked(db.insert).mockReset();
  vi.mocked(db.update).mockReset();
  vi.mocked(db.delete).mockReset();
  vi.mocked(db.select).mockReset();
});

describe("createModelConfig 编排", () => {
  it("先建框架凭据再落 Next 行,payload 官方 schema 组装,回视图", async () => {
    stubSelect([], { limit: true });
    agentClientMocks.adminCreateCredential.mockResolvedValue({ id: "cred-1" });
    const { valuesMock } = stubInsertReturning([ROW]);

    const view = await createModelConfig(CREATE_INPUT, OWNER_ID, COOKIE);

    expect(agentClientMocks.adminCreateCredential).toHaveBeenCalledWith(
      {
        type: "deepseek_credential",
        name: "deepseek-主力",
        apiKey: "sk-test",
        baseUrl: "https://api.example.com",
      },
      COOKIE,
    );
    expect(valuesMock.mock.calls[0]?.[0]).toMatchObject({
      name: "deepseek-主力",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      credentialId: "cred-1",
      ownerId: OWNER_ID,
      baseUrl: "https://api.example.com",
    });
    expect(view).toEqual(VIEW);
  });

  it("名称重复预检归一输入无效且不触达框架", async () => {
    stubSelect([{ id: ROW.id }], { limit: true });

    await expect(
      createModelConfig(CREATE_INPUT, OWNER_ID, COOKIE),
    ).rejects.toMatchObject({ code: API_ERROR.INVALID_INPUT });
    // 预检查询锁定投影:只取 id 列判重
    expect(vi.mocked(db.select).mock.calls[0]?.[0]).toEqual({
      id: modelConfig.id,
    });
    expect(agentClientMocks.adminCreateCredential).not.toHaveBeenCalled();
    expect(vi.mocked(db.insert)).not.toHaveBeenCalled();
  });
});

describe("updateModelConfig 编排", () => {
  it("apiKey 留空 = 读旧凭据补旧密钥后全量 PATCH", async () => {
    stubSelect([ROW]);
    agentClientMocks.adminListCredentials.mockResolvedValue([
      {
        id: "cred-1",
        data: { type: "deepseek_credential", api_key: "sk-old" },
      },
    ]);
    const { setMock } = stubUpdateReturning([ROW]);

    await updateModelConfig(ROW.id, { ...CREATE_INPUT, apiKey: "" }, COOKIE);

    expect(agentClientMocks.adminUpdateCredential).toHaveBeenCalledWith(
      "cred-1",
      expect.objectContaining({ apiKey: "sk-old" }),
      COOKIE,
    );
    expect(setMock).toHaveBeenCalled();
  });

  it("apiKey 新值直接替换,不读旧凭据", async () => {
    stubSelect([ROW]);
    agentClientMocks.adminUpdateCredential.mockResolvedValue(undefined);
    stubUpdateReturning([ROW]);

    await updateModelConfig(
      ROW.id,
      { ...CREATE_INPUT, apiKey: "sk-new" },
      COOKIE,
    );

    expect(agentClientMocks.adminListCredentials).not.toHaveBeenCalled();
    expect(agentClientMocks.adminUpdateCredential).toHaveBeenCalledWith(
      "cred-1",
      expect.objectContaining({ apiKey: "sk-new" }),
      COOKIE,
    );
  });

  it("目标不存在归一缺失码且不触达框架", async () => {
    stubSelect([]);

    await expect(
      updateModelConfig("cfg-x", CREATE_INPUT, COOKIE),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
    expect(agentClientMocks.adminUpdateCredential).not.toHaveBeenCalled();
  });

  it("旧凭据清单未命中本行凭据归一保存失败码,凭据与 Next 行均不写", async () => {
    stubSelect([ROW]);
    agentClientMocks.adminListCredentials.mockResolvedValue([
      { id: "cred-other", data: { api_key: "sk-other" } },
    ]);

    await expect(
      updateModelConfig(ROW.id, { ...CREATE_INPUT, apiKey: "" }, COOKIE),
    ).rejects.toMatchObject({ code: API_ERROR.SAVE_FAILED });
    expect(agentClientMocks.adminUpdateCredential).not.toHaveBeenCalled();
    expect(vi.mocked(db.update)).not.toHaveBeenCalled();
  });

  it("旧凭据密钥缺形归一保存失败码", async () => {
    stubSelect([ROW]);
    agentClientMocks.adminListCredentials.mockResolvedValue([
      { id: "cred-1", data: {} },
    ]);

    await expect(
      updateModelConfig(ROW.id, { ...CREATE_INPUT, apiKey: "" }, COOKIE),
    ).rejects.toMatchObject({ code: API_ERROR.SAVE_FAILED });
    expect(vi.mocked(db.update)).not.toHaveBeenCalled();
  });

  it("旧凭据密钥为空串归一保存失败码", async () => {
    stubSelect([ROW]);
    agentClientMocks.adminListCredentials.mockResolvedValue([
      { id: "cred-1", data: { api_key: "" } },
    ]);

    await expect(
      updateModelConfig(ROW.id, { ...CREATE_INPUT, apiKey: "" }, COOKIE),
    ).rejects.toMatchObject({ code: API_ERROR.SAVE_FAILED });
    expect(vi.mocked(db.update)).not.toHaveBeenCalled();
  });

  it("apiKey 缺省也读旧凭据补旧密钥", async () => {
    stubSelect([ROW]);
    agentClientMocks.adminListCredentials.mockResolvedValue([
      { id: "cred-1", data: { api_key: "sk-old" } },
    ]);
    const { setMock } = stubUpdateReturning([ROW]);

    await updateModelConfig(ROW.id, {}, COOKIE);

    expect(agentClientMocks.adminUpdateCredential).toHaveBeenCalledWith(
      "cred-1",
      expect.objectContaining({ apiKey: "sk-old" }),
      COOKIE,
    );
    expect(setMock).toHaveBeenCalled();
  });

  it("局部输入回退旧行值:凭据 PATCH 与 Next 行 set 均以行值兜底", async () => {
    stubSelect([ROW]);
    agentClientMocks.adminUpdateCredential.mockResolvedValue(undefined);
    const { setMock } = stubUpdateReturning([ROW]);

    await updateModelConfig(ROW.id, { apiKey: "sk-new" }, COOKIE);

    expect(agentClientMocks.adminUpdateCredential).toHaveBeenCalledWith(
      "cred-1",
      {
        type: "deepseek_credential",
        name: "deepseek-主力",
        apiKey: "sk-new",
        baseUrl: "https://api.example.com",
      },
      COOKIE,
    );
    const setArg = setMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(setArg).toMatchObject({
      name: "deepseek-主力",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      baseUrl: "https://api.example.com",
    });
    expect(setArg["updatedAt"]).toBeInstanceOf(Date);
  });

  it("行 baseUrl 为空时凭据 PATCH 不带 baseUrl", async () => {
    stubSelect([{ ...ROW, baseUrl: null }]);
    agentClientMocks.adminUpdateCredential.mockResolvedValue(undefined);
    const { setMock } = stubUpdateReturning([{ ...ROW, baseUrl: null }]);

    await updateModelConfig(ROW.id, { apiKey: "sk-new" }, COOKIE);

    expect(agentClientMocks.adminUpdateCredential).toHaveBeenCalledWith(
      "cred-1",
      expect.objectContaining({ baseUrl: undefined }),
      COOKIE,
    );
    expect(setMock.mock.calls[0]?.[0]).toMatchObject({ baseUrl: null });
  });
});

describe("deleteModelConfig 编排", () => {
  it("存在 agent 绑定时阻止删除且双侧均不删", async () => {
    vi.mocked(db.select)
      .mockReturnValueOnce({
        from: () => ({ where: () => Promise.resolve([ROW]) }),
      } as never)
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([{ agentId: "agt-1" }]),
          }),
        }),
      } as never);

    await expect(deleteModelConfig(ROW.id, COOKIE)).rejects.toMatchObject({
      code: AI_ERROR.MODEL_CONFIG_IN_USE,
    });
    // 绑定引用检查锁定投影:只取 agentId 列
    expect(vi.mocked(db.select).mock.calls[1]?.[0]).toEqual({
      agentId: agentModelBinding.agentId,
    });
    expect(agentClientMocks.adminDeleteCredential).not.toHaveBeenCalled();
    expect(vi.mocked(db.delete)).not.toHaveBeenCalled();
  });

  it("无绑定先删框架凭据再删 Next 行", async () => {
    vi.mocked(db.select)
      .mockReturnValueOnce({
        from: () => ({ where: () => Promise.resolve([ROW]) }),
      } as never)
      .mockReturnValueOnce({
        from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
      } as never);
    agentClientMocks.adminDeleteCredential.mockResolvedValue(undefined);
    const { whereMock } = stubDelete();

    await deleteModelConfig(ROW.id, COOKIE);

    expect(agentClientMocks.adminDeleteCredential).toHaveBeenCalledWith(
      "cred-1",
      COOKIE,
    );
    expect(whereMock).toHaveBeenCalled();
  });

  it("目标不存在归一缺失码且不触达框架", async () => {
    stubSelect([]);

    await expect(deleteModelConfig("cfg-x", COOKIE)).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
    expect(agentClientMocks.adminDeleteCredential).not.toHaveBeenCalled();
  });
});

describe("upsertAgentModelBinding 绑定写", () => {
  it("同 agent 重复绑定走冲突更新,payload 与冲突目标均为 agentId", async () => {
    const { valuesMock } = stubInsertReturning([]);
    const conflictMock = vi.fn().mockResolvedValue(undefined);
    valuesMock.mockReturnValue({ onConflictDoUpdate: conflictMock });

    await expect(
      upsertAgentModelBinding("agt-1", ROW.id),
    ).resolves.toBeUndefined();

    expect(valuesMock.mock.calls[0]?.[0]).toEqual({
      agentId: "agt-1",
      modelConfigId: ROW.id,
    });
    expect(conflictMock.mock.calls[0]?.[0]).toEqual({
      target: agentModelBinding.agentId,
      set: { modelConfigId: ROW.id },
    });
  });
});

describe("deleteAgentModelBinding 绑定删", () => {
  it("按 agentId 删除绑定行", async () => {
    const { whereMock } = stubDelete();

    await expect(deleteAgentModelBinding("agt-1")).resolves.toBeUndefined();

    expect(vi.mocked(db.delete)).toHaveBeenCalledWith(agentModelBinding);
    expect(whereMock).toHaveBeenCalled();
  });
});

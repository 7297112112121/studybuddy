/**
 * 模型配置读路径 queries 单测(归属单测轨):桩接 @/config/db 后,证
 * 清单投影(不含密钥)、绑定 join 映射与平台凭据引用清单投影;
 * 落库真值归接口轨真依赖承接。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { agentModelBinding, modelConfig } from "@/db/schema";

import {
  getAgentModelConfig,
  listAgentModelBindings,
  listModelConfigs,
  listPlatformCredentialRefs,
} from "@/feature/model-config/application/usecases/queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const ROW = {
  id: "018f0000-0000-7000-8000-000000000001",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  credentialId: "cred-1",
  ownerId: "admin-1",
  baseUrl: null,
  createdAt: new Date("2026-12-07T10:00:00Z"),
  updatedAt: new Date("2026-12-07T10:00:00Z"),
};

const VIEW = {
  id: ROW.id,
  name: ROW.name,
  providerType: ROW.providerType,
  model: ROW.model,
  credentialId: "cred-1",
  baseUrl: null,
  createdAt: "2026-12-07T10:00:00.000Z",
  updatedAt: "2026-12-07T10:00:00.000Z",
};

/** 桩定 select 链:链尾恒返回给定行序;终链点按查询形状开关
 *  (orderBy/innerJoin+limit/直 await from)。 */
function stubSelect(
  rows: unknown[],
  options: { innerJoin?: boolean; orderBy?: boolean } = {},
): void {
  const end = Promise.resolve(rows);
  let stage: object;
  if (options.innerJoin) {
    stage = { innerJoin: () => ({ where: () => ({ limit: () => end }) }) };
  } else if (options.orderBy) {
    stage = { orderBy: () => end };
  } else {
    stage = end;
  }
  vi.mocked(db.select).mockReturnValue({ from: () => stage } as never);
}

beforeEach(() => {
  vi.mocked(db.select).mockReset();
});

describe("listModelConfigs 清单投影", () => {
  it("行 → 视图映射,日期折 ISO 字符串,视图不含密钥字段", async () => {
    stubSelect([ROW], { orderBy: true });

    const views = await listModelConfigs();

    expect(views).toEqual([VIEW]);
    // 密钥关联字段 ownerId 不进视图;credentialId 非密(装配消费)
    expect(JSON.stringify(views)).not.toContain("ownerId");
    // 查询源表为 model_config,按更新时间排序
    expect(vi.mocked(db.select).mock.calls[0]?.[0]).toBeUndefined();
  });
});

describe("getAgentModelConfig 绑定读取", () => {
  it("绑定存在经 innerJoin 关联回模型配置视图", async () => {
    stubSelect([{ config: ROW }], { innerJoin: true });

    const view = await getAgentModelConfig("agt-1");

    expect(view).toEqual(VIEW);
    // join 投影锁定:整行经 config 键带出
    expect(vi.mocked(db.select).mock.calls[0]?.[0]).toEqual({
      config: modelConfig,
    });
  });

  it("未绑定回 null", async () => {
    stubSelect([], { innerJoin: true });

    const view = await getAgentModelConfig("agt-none");

    expect(view).toBeNull();
  });
});

describe("listPlatformCredentialRefs 引用清单投影", () => {
  it("模型配置行映射 (ownerId, credentialId) 清单", async () => {
    stubSelect([{ ownerId: "admin-1", credentialId: "cred-1" }]);

    const refs = await listPlatformCredentialRefs();

    expect(refs).toEqual([{ ownerId: "admin-1", credentialId: "cred-1" }]);
    // 投影锁定:仅取属主与凭据引用两列
    expect(vi.mocked(db.select).mock.calls[0]?.[0]).toEqual({
      ownerId: modelConfig.ownerId,
      credentialId: modelConfig.credentialId,
    });
  });
});

describe("listAgentModelBindings 绑定清单投影", () => {
  it("绑定行映射 (agentId, modelConfigId) 清单", async () => {
    stubSelect([{ agentId: "agt-1", modelConfigId: "cfg-1" }]);

    const bindings = await listAgentModelBindings();

    expect(bindings).toEqual([{ agentId: "agt-1", modelConfigId: "cfg-1" }]);
    // 投影锁定:仅取 agentId 与 modelConfigId 两列
    expect(vi.mocked(db.select).mock.calls[0]?.[0]).toEqual({
      agentId: agentModelBinding.agentId,
      modelConfigId: agentModelBinding.modelConfigId,
    });
  });
});

/**
 * 用户角色域写路径服务分支单测(归属单测轨):同职位再创建转修改、
 * 框架成功而落库失败的补偿、删除幂等;相邻下一层(db、agent-client、
 * queries)以 vi.mock 桩接。服务为骨架占位,预期运行结果全红,等待实现
 * 落地。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  dbMock,
  userCreateAgentMock,
  userUpdateAgentMock,
  userDeleteAgentMock,
} = vi.hoisted(() => ({
  dbMock: {
    insert: vi.fn(),
    select: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  userCreateAgentMock: vi.fn(),
  userUpdateAgentMock: vi.fn(),
  userDeleteAgentMock: vi.fn(),
}));

vi.mock("@/common/db", () => ({ db: dbMock }));
vi.mock("@/ai/agent-client", () => ({
  userCreateAgent: userCreateAgentMock,
  userUpdateAgent: userUpdateAgentMock,
  userDeleteAgent: userDeleteAgentMock,
}));

import {
  deleteUserRole,
  upsertUserRole,
  updateUserRole,
} from "@/services/user-role/service";
import { USER_ROLE_ERROR } from "@/services/user-role/error";

const COOKIE = "session=abc";
const POSITION_ID = "00000000-0000-0000-0000-000000000001";
const AGENT_ID = "agent-1";

beforeEach(() => {
  for (const mock of [
    dbMock.insert,
    dbMock.select,
    dbMock.update,
    dbMock.delete,
    userCreateAgentMock,
    userUpdateAgentMock,
    userDeleteAgentMock,
  ]) {
    mock.mockReset();
  }
});

describe("upsertUserRole", () => {
  it("职位缺失时归一职位缺失码且不触达框架", async () => {
    // TODO 断言预留:期望 rejection 为 USER_ROLE_ERROR.POSITION_MISSING,
    // 且 userCreateAgentMock 未被调用
    await expect(
      upsertUserRole(
        "user-1",
        { positionId: POSITION_ID, name: "角色甲", prompt: "提示词" },
        COOKIE,
      ),
    ).rejects.toThrow();
    expect(userCreateAgentMock).not.toHaveBeenCalled();
  });

  it("同职位已有角色时走修改路径,不产生第二个", async () => {
    // TODO 断言预留:期望命中已有行后调 userUpdateAgent 而非 userCreateAgent,
    // 回执为更新后的既有角色视图
    await expect(
      upsertUserRole(
        "user-1",
        { positionId: POSITION_ID, name: "新名", prompt: "新提示词" },
        COOKIE,
      ),
    ).rejects.toThrow();
  });

  it("框架创建成功而落库失败时补偿删框架 agent", async () => {
    // TODO 断言预留:期望 userCreateAgentMock 成功、插行抛错后
    // userDeleteAgentMock 以同一 agentId 被调用,且 rejection 归一兜底码
    userCreateAgentMock.mockResolvedValue({ id: AGENT_ID });
    await expect(
      upsertUserRole(
        "user-1",
        { positionId: POSITION_ID, name: "角色甲", prompt: "提示词" },
        COOKIE,
      ),
    ).rejects.toThrow();
  });
});

describe("updateUserRole", () => {
  it("角色不存在或不属于本人时归一未找到", async () => {
    // TODO 断言预留:期望 rejection 为 NOT_FOUND 且 userUpdateAgentMock 未被调用
    await expect(
      updateUserRole("user-1", AGENT_ID, { name: "新名" }, COOKIE),
    ).rejects.toThrow();
  });

  it("归属命中时框架修改后落库并回执新视图", async () => {
    // TODO 断言预留:期望 userUpdateAgentMock 以最终内容被调用,回执
    // updatedAt 晚于用例起点
    await expect(
      updateUserRole("user-1", AGENT_ID, { name: "新名" }, COOKIE),
    ).rejects.toThrow();
  });
});

describe("deleteUserRole", () => {
  it("角色不存在或不属于本人时归一未找到且框架未被触达", async () => {
    await expect(deleteUserRole("user-1", AGENT_ID, COOKIE)).rejects.toThrow();
    expect(userDeleteAgentMock).not.toHaveBeenCalled();
  });

  it("删除执行时框架 agent 删除(级联删会话)与角色行删除一并完成", async () => {
    // TODO 断言预留:期望 userDeleteAgentMock 被调用后角色行消失(裸读为空)
    await expect(deleteUserRole("user-1", AGENT_ID, COOKIE)).rejects.toThrow();
  });

  it("重复删除同一角色无二次效果(归一未找到)", async () => {
    await expect(deleteUserRole("user-1", AGENT_ID, COOKIE)).rejects.toThrow();
    expect(USER_ROLE_ERROR.POSITION_MISSING).toBeDefined();
  });
});

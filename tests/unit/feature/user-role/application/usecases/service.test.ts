/**
 * 用户角色域写路径服务单测(src/services/user-role/service):桩接相邻层
 * (@/user-role/application/usecases/queries、@/position/application/usecases/queries、
 * @/share/ai/agent-client、@/config/db、@/config/logger),证职位存在性校验、
 * 同职位再创建转修改、框架成功而落库失败的补偿、归属断言与删除幂等;
 * 端点直调与落库真值归接口轨真依赖直调。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  userCreateAgent,
  userDeleteAgent,
  userUpdateAgent,
} from "@/share/ai/agent-client";
import { API_ERROR, ApiError } from "@/config/error";
import { USER_ROLE_ERROR } from "@/feature/user-role/error";
import type { UserRoleRow } from "@/feature/user-role/application/usecases/queries";
import {
  findUserRole,
  findUserRoleByPosition,
} from "@/feature/user-role/application/usecases/queries";
import { findPositionById } from "@/feature/position/application/usecases/queries";
import {
  deleteUserRole,
  upsertUserRole,
  updateUserRole,
} from "@/feature/user-role/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock("@/feature/user-role/application/usecases/queries", () => ({
  listUserRoles: vi.fn(),
  findUserRole: vi.fn(),
  findUserRoleByPosition: vi.fn(),
  getPositionModelConfig: vi.fn(),
}));
vi.mock("@/feature/position/application/usecases/queries", () => ({
  findPositionById: vi.fn(),
}));
vi.mock("@/share/ai/agent-client", () => ({
  userCreateAgent: vi.fn(),
  userUpdateAgent: vi.fn(),
  userDeleteAgent: vi.fn(),
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { db } from "@/config/db";

const insertMock = vi.mocked(db.insert);
const updateMock = vi.mocked(db.update);
const deleteMock = vi.mocked(db.delete);
const findUserRoleMock = vi.mocked(findUserRole);
const findUserRoleByPositionMock = vi.mocked(findUserRoleByPosition);
const findPositionByIdMock = vi.mocked(findPositionById);
const userCreateAgentMock = vi.mocked(userCreateAgent);
const userUpdateAgentMock = vi.mocked(userUpdateAgent);
const userDeleteAgentMock = vi.mocked(userDeleteAgent);

const COOKIE = "session=abc";
const USER_ID = "user-1";
const OTHER_USER_ID = "user-2";
const POSITION_ID = "00000000-0000-4000-8000-000000000001";
const AGENT_ID = "agent-1";

const POSITION_ROW = {
  id: POSITION_ID,
  name: "职位甲",
  basePrompt: "底稿提示词",
  createdAt: new Date("2026-12-01T08:00:00Z"),
  updatedAt: new Date("2026-12-01T08:00:00Z"),
};

const OWNED_ROW: UserRoleRow = {
  agentId: AGENT_ID,
  userId: USER_ID,
  positionId: POSITION_ID,
  name: "角色甲",
  prompt: "提示词",
  createdAt: new Date("2026-12-01T08:00:00Z"),
  updatedAt: new Date("2026-12-01T08:00:00Z"),
};

beforeEach(() => {
  for (const mock of [
    insertMock,
    updateMock,
    deleteMock,
    findUserRoleMock,
    findUserRoleByPositionMock,
    findPositionByIdMock,
    userCreateAgentMock,
    userUpdateAgentMock,
    userDeleteAgentMock,
  ]) {
    mock.mockReset();
  }
});

/** 桩定 insert 链:values 暴露为可观测 mock,链尾 returning 按指定已决。 */
function stubInsertTail(tail: "resolve" | "reject"): ReturnType<typeof vi.fn> {
  const valuesMock = vi.fn().mockReturnValue({
    returning:
      tail === "resolve"
        ? vi.fn().mockResolvedValue([OWNED_ROW])
        : vi.fn().mockRejectedValue(new Error("insert failed")),
  });
  insertMock.mockReturnValue({ values: valuesMock } as never);
  return valuesMock;
}

/** 桩定 update 链:set/where 暴露为可观测 mock,链尾 returning 回更新后行
    (patched 携带本次更新值,回执与更新内容一致)。 */
function stubUpdateTail(
  row: UserRoleRow,
  patched: Partial<UserRoleRow> = {},
): {
  setMock: ReturnType<typeof vi.fn>;
  whereMock: ReturnType<typeof vi.fn>;
} {
  const updatedRow = {
    ...row,
    ...patched,
    updatedAt: new Date("2026-12-02T08:00:00Z"),
  };
  const whereMock = vi.fn().mockReturnValue({
    returning: vi.fn().mockResolvedValue([updatedRow]),
  });
  const setMock = vi.fn().mockReturnValue({ where: whereMock });
  updateMock.mockReturnValue({ set: setMock } as never);
  return { setMock, whereMock };
}

describe("upsertUserRole 创建臂", () => {
  it("引用的职位缺失时归一职位缺失码且不触达框架", async () => {
    findPositionByIdMock.mockResolvedValue(undefined);

    const error = await upsertUserRole(
      USER_ID,
      { positionId: POSITION_ID, name: "角色甲", prompt: "提示词" },
      COOKIE,
    ).catch((error: unknown) => error);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(USER_ROLE_ERROR.POSITION_MISSING);
    expect(userCreateAgentMock).not.toHaveBeenCalled();
  });

  it("新建路径以最终内容创建框架 agent 并落库,回执视图", async () => {
    findPositionByIdMock.mockResolvedValue(POSITION_ROW);
    findUserRoleByPositionMock.mockResolvedValue(undefined);
    userCreateAgentMock.mockResolvedValue({ id: AGENT_ID });
    const valuesMock = stubInsertTail("resolve");

    const view = await upsertUserRole(
      USER_ID,
      { positionId: POSITION_ID, name: "角色甲", prompt: "提示词" },
      COOKIE,
    );

    expect(userCreateAgentMock).toHaveBeenCalledWith(
      { name: "角色甲", systemPrompt: "提示词" },
      COOKIE,
    );
    expect(valuesMock).toHaveBeenCalledWith({
      agentId: AGENT_ID,
      userId: USER_ID,
      positionId: POSITION_ID,
      name: "角色甲",
      prompt: "提示词",
    });
    expect(view).toEqual({
      agentId: AGENT_ID,
      positionId: POSITION_ID,
      name: "角色甲",
      prompt: "提示词",
      createdAt: "2026-12-01T08:00:00.000Z",
      updatedAt: "2026-12-01T08:00:00.000Z",
    });
  });

  it("框架创建成功而落库失败时补偿删框架 agent,不产生半生效", async () => {
    findPositionByIdMock.mockResolvedValue(POSITION_ROW);
    findUserRoleByPositionMock.mockResolvedValue(undefined);
    userCreateAgentMock.mockResolvedValue({ id: AGENT_ID });
    stubInsertTail("reject");

    await expect(
      upsertUserRole(
        USER_ID,
        { positionId: POSITION_ID, name: "角色甲", prompt: "提示词" },
        COOKIE,
      ),
    ).rejects.toThrow();

    expect(userDeleteAgentMock).toHaveBeenCalledWith(AGENT_ID, COOKIE);
  });
});

describe("upsertUserRole 转修改臂(同职位已有角色)", () => {
  it("同职位再创建走修改路径,不产生第二个", async () => {
    findPositionByIdMock.mockResolvedValue(POSITION_ROW);
    findUserRoleByPositionMock.mockResolvedValue(OWNED_ROW);
    const { setMock } = stubUpdateTail(OWNED_ROW, {
      name: "角色乙",
      prompt: "新提示词",
    });

    const view = await upsertUserRole(
      USER_ID,
      { positionId: POSITION_ID, name: "角色乙", prompt: "新提示词" },
      COOKIE,
    );

    expect(userCreateAgentMock).not.toHaveBeenCalled();
    expect(userUpdateAgentMock).toHaveBeenCalledWith(
      AGENT_ID,
      { name: "角色乙", systemPrompt: "新提示词" },
      COOKIE,
    );
    expect(setMock).toHaveBeenCalledWith({
      name: "角色乙",
      prompt: "新提示词",
      updatedAt: expect.any(Date),
    });
    expect(view.name).toBe("角色乙");
  });
});

describe("updateUserRole", () => {
  it("角色不存在或不属于本人时归一未找到且框架未被触达", async () => {
    findUserRoleMock.mockResolvedValue({
      ...OWNED_ROW,
      userId: OTHER_USER_ID,
    });

    const error = await updateUserRole(
      USER_ID,
      AGENT_ID,
      { name: "新名" },
      COOKIE,
    ).catch((error: unknown) => error);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(API_ERROR.NOT_FOUND);
    expect(userUpdateAgentMock).not.toHaveBeenCalled();
  });

  it("归属命中时框架修改后落库,回执以新名称呈现", async () => {
    findUserRoleMock.mockResolvedValue(OWNED_ROW);
    const { setMock } = stubUpdateTail(OWNED_ROW, { name: "新名" });

    const view = await updateUserRole(
      USER_ID,
      AGENT_ID,
      { name: "新名" },
      COOKIE,
    );

    expect(userUpdateAgentMock).toHaveBeenCalledWith(
      AGENT_ID,
      { name: "新名", systemPrompt: undefined },
      COOKIE,
    );
    expect(setMock).toHaveBeenCalledWith({
      name: "新名",
      prompt: "提示词",
      updatedAt: expect.any(Date),
    });
    expect(view.name).toBe("新名");
  });
});

describe("deleteUserRole", () => {
  it("角色不存在或不属于本人时归一未找到且框架未被触达", async () => {
    findUserRoleMock.mockResolvedValue(undefined);

    const error = await deleteUserRole(USER_ID, AGENT_ID, COOKIE).catch(
      (error: unknown) => error,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(API_ERROR.NOT_FOUND);
    expect(userDeleteAgentMock).not.toHaveBeenCalled();
  });

  it("归属命中时框架 agent 删除(级联删会话)与角色行删除一并完成", async () => {
    findUserRoleMock.mockResolvedValue(OWNED_ROW);
    const whereMock = vi.fn().mockResolvedValue(undefined);
    deleteMock.mockReturnValue({ where: whereMock } as never);

    await deleteUserRole(USER_ID, AGENT_ID, COOKIE);

    expect(userDeleteAgentMock).toHaveBeenCalledWith(AGENT_ID, COOKIE);
    expect(whereMock).toHaveBeenCalled();
  });

  it("重复删除同一角色归一未找到,无二次效果", async () => {
    findUserRoleMock.mockResolvedValue(undefined);

    const error = await deleteUserRole(USER_ID, AGENT_ID, COOKIE).catch(
      (error: unknown) => error,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(API_ERROR.NOT_FOUND);
  });
});

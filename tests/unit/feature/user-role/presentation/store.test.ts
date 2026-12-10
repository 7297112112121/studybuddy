/**
 * user-role store 编排测试(user-role 域 api 桩):loadUserRoles 装载写自身、
 * 三个写 action 成功后重取清单刷新、失败结果原样返回不抛出(调用侧呈现
 * 失败文案);竞态守卫归实现细节不在此断言。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useUserRoleStore } from "@/feature/user-role/presentation/store";

const userRoleApi = vi.hoisted(() => ({
  fetchChatUserRoles: vi.fn(),
  fetchChatUserRoleUpsert: vi.fn(),
  fetchChatUserRoleUpdate: vi.fn(),
  fetchChatUserRoleDelete: vi.fn(),
}));

vi.mock("@/feature/user-role/requests", () => ({
  fetchChatUserRoles: userRoleApi.fetchChatUserRoles,
  fetchChatUserRoleUpsert: userRoleApi.fetchChatUserRoleUpsert,
  fetchChatUserRoleUpdate: userRoleApi.fetchChatUserRoleUpdate,
  fetchChatUserRoleDelete: userRoleApi.fetchChatUserRoleDelete,
}));

const VIEW = {
  agentId: "agt-role-1",
  positionId: "00000000-0000-4000-8000-000000000001",
  name: "示例角色",
  prompt: "示例提示词",
  createdAt: "2026-12-10T00:00:00.000Z",
  updatedAt: "2026-12-10T00:00:00.000Z",
};

const UPSERT_INPUT = {
  positionId: "00000000-0000-4000-8000-000000000001",
  name: "示例角色",
  prompt: "示例提示词",
};

beforeEach(() => {
  userRoleApi.fetchChatUserRoles.mockResolvedValue({ ok: true, data: [VIEW] });
});

afterEach(() => {
  vi.clearAllMocks();
  useUserRoleStore.setState(useUserRoleStore.getInitialState(), true);
});

describe("user-role store 编排", () => {
  it("loadUserRoles:清单写入自身状态", async () => {
    const result = await useUserRoleStore.getState().loadUserRoles();

    expect(result?.ok).toBe(true);
    expect(useUserRoleStore.getState().userRoles).toEqual([VIEW]);
  });

  it("loadUserRoles:读失败原样返回,状态不写", async () => {
    userRoleApi.fetchChatUserRoles.mockResolvedValue({
      ok: false,
      error: { code: "INTERNAL", message: "" },
    });

    const result = await useUserRoleStore.getState().loadUserRoles();

    expect(result?.ok).toBe(false);
    expect(useUserRoleStore.getState().userRoles).toEqual([]);
  });

  it("submitUserRoleDraft:调创建端点后重取清单刷新", async () => {
    userRoleApi.fetchChatUserRoleUpsert.mockResolvedValue({
      ok: true,
      data: VIEW,
    });

    await useUserRoleStore.getState().submitUserRoleDraft(UPSERT_INPUT);

    expect(userRoleApi.fetchChatUserRoleUpsert).toHaveBeenCalledWith(
      UPSERT_INPUT,
    );
    expect(userRoleApi.fetchChatUserRoles).toHaveBeenCalled();
  });

  it("submitUserRoleDraft:失败原样返回且不触发清单重取", async () => {
    userRoleApi.fetchChatUserRoleUpsert.mockResolvedValue({
      ok: false,
      error: { code: "USER_ROLE_POSITION_MISSING", message: "" },
    });

    const result = await useUserRoleStore
      .getState()
      .submitUserRoleDraft(UPSERT_INPUT);

    expect(result?.ok).toBe(false);
    expect(userRoleApi.fetchChatUserRoles).not.toHaveBeenCalled();
  });

  it("updateUserRole:调修改端点携目标 agent id,成功后重取清单", async () => {
    userRoleApi.fetchChatUserRoleUpdate.mockResolvedValue({
      ok: true,
      data: VIEW,
    });

    await useUserRoleStore
      .getState()
      .updateUserRole("agt-role-1", { name: "新名称" });

    expect(userRoleApi.fetchChatUserRoleUpdate).toHaveBeenCalledWith(
      "agt-role-1",
      { name: "新名称" },
    );
    expect(userRoleApi.fetchChatUserRoles).toHaveBeenCalled();
  });

  it("deleteUserRole:调删除端点,成功后重取清单", async () => {
    userRoleApi.fetchChatUserRoleDelete.mockResolvedValue({
      ok: true,
      data: undefined,
    });

    await useUserRoleStore.getState().deleteUserRole("agt-role-1");

    expect(userRoleApi.fetchChatUserRoleDelete).toHaveBeenCalledWith(
      "agt-role-1",
    );
    expect(userRoleApi.fetchChatUserRoles).toHaveBeenCalled();
  });
});

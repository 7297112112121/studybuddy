/**
 * chat store 用户角色编排测试(chat/user-role 域 api 桩):loadUserRoles 装载写自身、
 * 三个写 action 成功后重取清单刷新、失败结果原样返回不抛出(调用侧呈现
 * BR-07 文案);竞态守卫复用 loadSeq 归实现细节不在此断言。红靶:store
 * action 尚为实现轨 TODO 壳。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useChatStore } from "@/stores/chat";

const chatApi = vi.hoisted(() => ({
  fetchChatAgents: vi.fn(),
  fetchChatCreateSession: vi.fn(),
  fetchChatSessions: vi.fn(),
  fetchChatUserRoles: vi.fn(),
  fetchChatUserRoleUpsert: vi.fn(),
  fetchChatUserRoleUpdate: vi.fn(),
  fetchChatUserRoleDelete: vi.fn(),
}));

vi.mock("@/feature/chat/requests", () => ({
  fetchChatAgents: chatApi.fetchChatAgents,
  fetchChatCreateSession: chatApi.fetchChatCreateSession,
  fetchChatSessions: chatApi.fetchChatSessions,
}));

vi.mock("@/feature/user-role/requests", () => ({
  fetchChatUserRoles: chatApi.fetchChatUserRoles,
  fetchChatUserRoleUpsert: chatApi.fetchChatUserRoleUpsert,
  fetchChatUserRoleUpdate: chatApi.fetchChatUserRoleUpdate,
  fetchChatUserRoleDelete: chatApi.fetchChatUserRoleDelete,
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
  chatApi.fetchChatUserRoles.mockResolvedValue({ ok: true, data: [VIEW] });
});

afterEach(() => {
  vi.clearAllMocks();
  useChatStore.setState({ userRoles: [] });
});

describe("chat store 用户角色编排", () => {
  it("loadUserRoles:清单写入自身状态", async () => {
    const result = await useChatStore.getState().loadUserRoles();

    expect(result?.ok).toBe(true);
    expect(useChatStore.getState().userRoles).toEqual([VIEW]);
  });

  it("loadUserRoles:读失败原样返回,状态不写", async () => {
    chatApi.fetchChatUserRoles.mockResolvedValue({
      ok: false,
      error: { code: "INTERNAL", message: "" },
    });

    const result = await useChatStore.getState().loadUserRoles();

    expect(result?.ok).toBe(false);
    expect(useChatStore.getState().userRoles).toEqual([]);
  });

  it("loadAgents 与 loadUserRoles 并行装载互不冲销(独立竞态域)", async () => {
    chatApi.fetchChatAgents.mockResolvedValue({ ok: true, data: [] });
    chatApi.fetchChatUserRoles.mockResolvedValue({ ok: true, data: [VIEW] });

    await Promise.all([
      useChatStore.getState().loadAgents(),
      useChatStore.getState().loadUserRoles(),
    ]);

    // 共用竞态序号时后发响应会把先发判过期丢弃,loaded 永不落定(挂载卡死)
    expect(useChatStore.getState().loaded).toBe(true);
    expect(useChatStore.getState().userRoles).toEqual([VIEW]);
  });

  it("submitUserRoleDraft:调创建端点后重取清单刷新", async () => {
    chatApi.fetchChatUserRoleUpsert.mockResolvedValue({ ok: true, data: VIEW });

    await useChatStore.getState().submitUserRoleDraft(UPSERT_INPUT);

    expect(chatApi.fetchChatUserRoleUpsert).toHaveBeenCalledWith(UPSERT_INPUT);
    expect(chatApi.fetchChatUserRoles).toHaveBeenCalled();
  });

  it("submitUserRoleDraft:失败原样返回且不触发清单重取", async () => {
    chatApi.fetchChatUserRoleUpsert.mockResolvedValue({
      ok: false,
      error: { code: "USER_ROLE_POSITION_MISSING", message: "" },
    });

    const result = await useChatStore
      .getState()
      .submitUserRoleDraft(UPSERT_INPUT);

    expect(result?.ok).toBe(false);
    expect(chatApi.fetchChatUserRoles).not.toHaveBeenCalled();
  });

  it("updateUserRole:调修改端点携目标 agent id,成功后重取清单", async () => {
    chatApi.fetchChatUserRoleUpdate.mockResolvedValue({ ok: true, data: VIEW });

    await useChatStore
      .getState()
      .updateUserRole("agt-role-1", { name: "新名称" });

    expect(chatApi.fetchChatUserRoleUpdate).toHaveBeenCalledWith("agt-role-1", {
      name: "新名称",
    });
    expect(chatApi.fetchChatUserRoles).toHaveBeenCalled();
  });

  it("deleteUserRole:调删除端点,成功后重取清单", async () => {
    chatApi.fetchChatUserRoleDelete.mockResolvedValue({
      ok: true,
      data: undefined,
    });

    await useChatStore.getState().deleteUserRole("agt-role-1");

    expect(chatApi.fetchChatUserRoleDelete).toHaveBeenCalledWith("agt-role-1");
    expect(chatApi.fetchChatUserRoles).toHaveBeenCalled();
  });
});

/**
 * chat 用户级角色端点词汇测试(请求契约桩):四端点的 URL/方法/请求体
 * 与响应复验 schema 接线断言;端点词汇为 API_ROUTES 单一来源,不写死
 * 字面 URL。红靶:fetch 方法体尚为实现轨 TODO 壳。
 */
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";

import { API_ROUTES, apiChatUserRole } from "@/config/routes";
import { userRoleViewsSchema } from "@/feature/user-role/validation";

const contract = vi.hoisted(() => ({
  requestContractResult: vi.fn(),
}));

vi.mock("@/share/api/contract", () => ({
  requestContractResult: contract.requestContractResult,
}));

import {
  fetchChatUserRoles,
  fetchChatUserRoleDelete,
  fetchChatUserRoleUpdate,
  fetchChatUserRoleUpsert,
} from "@/feature/user-role/requests";

const VIEW = {
  agentId: "agt-role-1",
  positionId: "00000000-0000-4000-8000-000000000001",
  name: "示例角色",
  prompt: "示例提示词",
  createdAt: "2026-12-10T00:00:00.000Z",
  updatedAt: "2026-12-10T00:00:00.000Z",
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("chat 用户级角色端点词汇", () => {
  beforeEach(() => {
    contract.requestContractResult.mockResolvedValue({ ok: true, data: [] });
  });

  it("读端点:列用户级角色指向 chatUserRoutes 词汇,复验 userRoleViewsSchema", async () => {
    await fetchChatUserRoles();

    expect(contract.requestContractResult).toHaveBeenCalledTimes(1);
    const [url, init, schema] = contract.requestContractResult.mock.calls[0];
    expect(url).toBe(API_ROUTES.chatUserRoles);
    expect(init).toBeUndefined();
    expect(schema).toBe(userRoleViewsSchema);
  });

  it("写端点·创建:POST chatUserRoutes,body 携职位/名称/提示词", async () => {
    await fetchChatUserRoleUpsert({
      positionId: "00000000-0000-4000-8000-000000000001",
      name: "示例角色",
      prompt: "示例提示词",
    });

    const [url, init] = contract.requestContractResult.mock.calls[0];
    expect(url).toBe(API_ROUTES.chatUserRoles);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      positionId: "00000000-0000-4000-8000-000000000001",
      name: "示例角色",
      prompt: "示例提示词",
    });
  });

  it("写端点·修改:PATCH 单角色端点,body 仅携变更字段", async () => {
    await fetchChatUserRoleUpdate("agt-role-1", { name: "新名称" });

    const [url, init] = contract.requestContractResult.mock.calls[0];
    expect(url).toBe(apiChatUserRole("agt-role-1"));
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ name: "新名称" });
  });

  it("写端点·删除:DELETE 单角色端点,无请求体", async () => {
    await fetchChatUserRoleDelete("agt-role-1");

    const [url, init] = contract.requestContractResult.mock.calls[0];
    expect(url).toBe(apiChatUserRole("agt-role-1"));
    expect(init.method).toBe("DELETE");
    expect(init.body).toBeUndefined();
  });

  it("响应回执经契约结果透传(成功载荷为角色视图)", async () => {
    contract.requestContractResult.mockResolvedValue({ ok: true, data: VIEW });

    const result = await fetchChatUserRoleUpsert({
      positionId: "00000000-0000-4000-8000-000000000001",
      name: "示例角色",
      prompt: "示例提示词",
    });

    expect(result).toEqual({ ok: true, data: VIEW });
  });
});

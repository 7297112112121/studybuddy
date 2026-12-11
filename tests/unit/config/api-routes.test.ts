/**
 * 统一接口端点路径锁定(src/config/routes):静态路径字面值全集与动态段
 * 构造产出逐字锁定;改动即有意变更,须同步本测试与全部消费方。
 */
import { describe, expect, it } from "vitest";

import {
  API_ROUTES,
  apiAdminAgent,
  apiAdminAgentPublish,
  apiAdminAgentTools,
  apiAdminPosition,
  apiAdminModelConfig,
  apiAdminTool,
  apiAdminToolAffectedAgents,
  apiAdminToolState,
  apiCalendarEntry,
  apiChatUserRole,
} from "@/config/routes";

describe("API_ROUTES 静态端点路径锁定", () => {
  it("路径全集与现行契约逐字一致(改动即有意变更,须同步本测试)", () => {
    expect(API_ROUTES).toEqual({
      adminAgents: "/api/admin/agents",
      adminCredentialTypes: "/api/admin/credential-types",
      adminModelConfigs: "/api/admin/model-configs",
      adminPositions: "/api/admin/positions",
      adminTools: "/api/admin/tools",
      authRegister: "/api/auth/register",
      calendarEntries: "/api/calendar/entries",
      chatAgents: "/api/chat/agents",
      chatButlerOutreach: "/api/chat/butler/outreach",
      chatButlerOutreachRead: "/api/chat/butler/outreach/read",
      chatMessages: "/api/chat/messages",
      chatSessions: "/api/chat/sessions",
      chatUserRoles: "/api/chat/user-roles",
      internalAgentOwners: "/api/internal/agent-owners",
      internalPlatformCredentials: "/api/internal/platform-credentials",
      internalPositions: "/api/internal/positions",
      internalToolAssembly: "/api/internal/tool-assembly",
    });
  });
});

describe("动态段端点构造(encodeURIComponent 编码单点)", () => {
  it("apiCalendarEntry 编码条目 id 落入日历条目动态段", () => {
    expect(apiCalendarEntry("abc")).toBe("/api/calendar/entries/abc");
    expect(apiCalendarEntry("e/1")).toBe("/api/calendar/entries/e%2F1");
  });

  it("apiAdminAgent 编码 agent id 落入 admin agent 动态段", () => {
    expect(apiAdminAgent("a/1")).toBe("/api/admin/agents/a%2F1");
  });

  it("apiAdminModelConfig 编码配置 id 落入 admin 模型配置动态段", () => {
    expect(apiAdminModelConfig("c/1")).toBe("/api/admin/model-configs/c%2F1");
  });

  it("apiAdminTool 编码工具 id 落入 admin 工具动态段", () => {
    expect(apiAdminTool("t/1")).toBe("/api/admin/tools/t%2F1");
  });

  it("apiAdminToolState 编码工具 id 并携带 /state 后缀", () => {
    expect(apiAdminToolState("t/1")).toBe("/api/admin/tools/t%2F1/state");
  });

  it("apiAdminToolAffectedAgents 编码工具 id 并携带 /affected-agents 后缀", () => {
    expect(apiAdminToolAffectedAgents("t/1")).toBe(
      "/api/admin/tools/t%2F1/affected-agents",
    );
  });

  it("apiAdminAgentPublish 编码 agent id 并携带 /publish 后缀", () => {
    expect(apiAdminAgentPublish("a/1")).toBe("/api/admin/agents/a%2F1/publish");
  });

  it("apiAdminPosition 编码职位 id 落入 admin 职位动态段", () => {
    expect(apiAdminPosition("p/1")).toBe("/api/admin/positions/p%2F1");
  });

  it("apiAdminAgentTools 编码 agent id 并携带 /tools 后缀", () => {
    expect(apiAdminAgentTools("a/1")).toBe("/api/admin/agents/a%2F1/tools");
  });

  it("apiChatUserRole 编码 agent id 落入 chat 用户级角色动态段", () => {
    expect(apiChatUserRole("a/1")).toBe("/api/chat/user-roles/a%2F1");
  });
});

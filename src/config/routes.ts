/**
 * 路由词汇单一来源:页面路由(ROUTES)与统一接口端点路径(API_ROUTES 与
 * 动态段构造)同文件共引,客户端端点词汇与接口测试共用;静态端点路径
 * 字面量经 typedRoutes 生成路由联合在编译期校验,动态段构造以 as Route
 * 单点收口（含条目 id 编码策略）。
 */
import type { Route } from "next";

/** 页面静态路径。 */
export const ROUTES = {
  login: "/login",
  register: "/register",
  workbench: "/workbench",
  calendar: "/calendar",
  admin: "/admin",
  adminModelConfigs: "/admin/model-configs",
  adminTools: "/admin/tools",
  adminPositions: "/admin/positions",
  adminLogin: "/admin/login",
} as const;

export type Routes = typeof ROUTES;

/** 统一接口静态端点路径:拼写漂移即编译错。 */
export const API_ROUTES = {
  adminAgents: "/api/admin/agents",
  adminCredentialTypes: "/api/admin/credential-types",
  adminModelConfigs: "/api/admin/model-configs",
  adminPositions: "/api/admin/positions",
  adminTools: "/api/admin/tools",
  authRegister: "/api/auth/register",
  calendarEntries: "/api/calendar/entries",
  chatAgents: "/api/chat/agents",
  chatMessages: "/api/chat/messages",
  chatSessions: "/api/chat/sessions",
  chatUserRoles: "/api/chat/user-roles",
  internalAgentOwners: "/api/internal/agent-owners",
  internalPlatformCredentials: "/api/internal/platform-credentials",
  internalPositions: "/api/internal/positions",
  internalToolAssembly: "/api/internal/tool-assembly",
} satisfies Record<string, Route>;

/** 日历条目端点（动态段 [id]）:路径形状与条目 id 编码单点构造。 */
export function apiCalendarEntry(entryId: string): Route {
  return `/api/calendar/entries/${encodeURIComponent(entryId)}` as Route;
}

/** admin agent 端点（动态段 [id]）:路径形状与 agent id 编码单点构造。 */
export function apiAdminAgent(agentId: string): Route {
  return `/api/admin/agents/${encodeURIComponent(agentId)}` as Route;
}

/** admin 模型配置端点（动态段 [id]）:路径形状与配置 id 编码单点构造。 */
export function apiAdminModelConfig(configId: string): Route {
  return `/api/admin/model-configs/${encodeURIComponent(configId)}` as Route;
}

/** admin 工具端点（动态段 [id]）:路径形状与工具 id 编码单点构造。 */
export function apiAdminTool(toolId: string): Route {
  return `/api/admin/tools/${encodeURIComponent(toolId)}` as Route;
}

/** admin 工具状态端点（动态段 [id]）:启用/禁用(禁用即踢出)单点构造。 */
export function apiAdminToolState(toolId: string): Route {
  return `/api/admin/tools/${encodeURIComponent(toolId)}/state` as Route;
}

/** admin 工具受影响 agent 端点（动态段 [id]）:禁用确认弹窗反查。 */
export function apiAdminToolAffectedAgents(toolId: string): Route {
  return `/api/admin/tools/${encodeURIComponent(toolId)}/affected-agents` as Route;
}

/** admin agent 工具配置端点（动态段 [agentId]）:agent 工具集整组替换。 */
export function apiAdminAgentTools(agentId: string): Route {
  return `/api/admin/agents/${encodeURIComponent(agentId)}/tools` as Route;
}

/** admin agent 发布端点（动态段 [agentId]）:发布/取消发布唯一转换通道。 */
export function apiAdminAgentPublish(agentId: string): Route {
  return `/api/admin/agents/${encodeURIComponent(agentId)}/publish` as Route;
}

/** admin 职位端点（动态段 [id]）:职位修改/删除单点构造。 */
export function apiAdminPosition(positionId: string): Route {
  return `/api/admin/positions/${encodeURIComponent(positionId)}` as Route;
}

/** admin 职位模型绑定端点（动态段 [id]）:绑定设置/解绑单点构造。 */
export function apiAdminPositionModelConfig(positionId: string): Route {
  return `/api/admin/positions/${encodeURIComponent(positionId)}/model-config` as Route;
}

/** admin agent 引导配置端点（动态段 [agentId]）:主动发问开关单点构造。 */
export function apiAdminAgentGuidance(agentId: string): Route {
  return `/api/admin/agents/${encodeURIComponent(agentId)}/guidance` as Route;
}

/** 用户角色端点（动态段 [agentId]）:修改/删除单点构造。 */
export function apiChatUserRole(agentId: string): Route {
  return `/api/chat/user-roles/${encodeURIComponent(agentId)}` as Route;
}

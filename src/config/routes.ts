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
  bank: "/bank",
  classroom: "/classroom",
  practice: "/practice",
  practiceWrongBook: "/practice/wrong-book",
  admin: "/admin",
  adminGradingBinding: "/admin/grading-binding",
  adminBackground: "/admin/background",
  adminModelConfigs: "/admin/model-configs",
  adminTools: "/admin/tools",
  adminObservability: "/admin/observability",
  adminLogin: "/admin/login",
} as const;

export type Routes = typeof ROUTES;

/** 课堂代码端点(动态段 [codeId]):路径形状与代码 id 编码单点构造。 */
export function apiClassroomCode(codeId: string): Route {
  return `/api/classroom/codes/${encodeURIComponent(codeId)}` as Route;
}

/** 课堂代码名称端点(动态段 [codeId]):AI 重命名单点构造(AXY-39 D-09)。 */
export function apiClassroomCodeName(codeId: string): Route {
  return `/api/classroom/codes/${encodeURIComponent(codeId)}/name` as Route;
}

/** 统一接口静态端点路径:拼写漂移即编译错。 */
export const API_ROUTES = {
  adminAgents: "/api/admin/agents",
  adminBackgroundConfig: "/api/admin/background-config",
  adminCredentialTypes: "/api/admin/credential-types",
  adminDispatchRules: "/api/admin/dispatch-rules",
  adminGradingBinding: "/api/admin/grading-binding",
  adminModelConfigs: "/api/admin/model-configs",
  adminTools: "/api/admin/tools",
  adminObservabilitySessions: "/api/admin/observability/sessions",
  adminObservabilityUsage: "/api/admin/observability/usage",
  internalObservabilityCalls: "/api/internal/observability/calls",
  presetAgents: "/api/admin/preset-agents",
  authRegister: "/api/auth/register",
  bankQuestions: "/api/bank/questions",
  bankRecommended: "/api/bank/recommended",
  bankTree: "/api/bank/tree",
  calendarEntries: "/api/calendar/entries",
  timetableCourses: "/api/calendar/timetable-courses",
  timetableCoursesUpload: "/api/calendar/timetable-courses/upload",
  chatAgents: "/api/chat/agents",
  classroomCodes: "/api/classroom/codes",
  classroomCodeLastOpened: "/api/classroom/codes/last-opened",
  classroomRun: "/api/classroom/run",
  classroomRunStream: "/api/classroom/run/stream",
  classroomRunInput: "/api/classroom/run/input",
  classroomRunTerminate: "/api/classroom/run/terminate",
  chatAskUser: "/api/chat/ask-user",
  chatInterrupt: "/api/chat/interrupt",
  chatMessages: "/api/chat/messages",
  chatPreviews: "/api/chat/previews",
  chatSessions: "/api/chat/sessions",
  internalAgentOwners: "/api/internal/agent-owners",
  internalAgentMemory: "/api/internal/agent-memory",
  internalPlatformCredentials: "/api/internal/platform-credentials",
  internalToolAssembly: "/api/internal/tool-assembly",
  plans: "/api/plans",
  practiceAnswer: "/api/practice/answer",
  practiceGrade: "/api/practice/grade",
  practiceProgress: "/api/practice/progress",
  practiceSkip: "/api/practice/skip",
  practiceStart: "/api/practice/start",
  practiceWrongRecords: "/api/practice/wrong-records",
  practiceWrongStats: "/api/practice/wrong-stats",
  workbenchLayout: "/api/workbench/layout",
} satisfies Record<string, Route>;

/** 日历条目端点（动态段 [id]）:路径形状与条目 id 编码单点构造。 */
export function apiCalendarEntry(entryId: string): Route {
  return `/api/calendar/entries/${encodeURIComponent(entryId)}` as Route;
}

export function apiTimetableCourse(courseId: string): Route {
  return `/api/calendar/timetable-courses/${encodeURIComponent(courseId)}` as Route;
}

/** 题库题目端点(动态段 [id]):清除单题单点构造。 */
export function apiBankQuestion(questionId: string): Route {
  return `/api/bank/questions/${encodeURIComponent(questionId)}` as Route;
}

/** 计划端点（动态段 [id]）:重命名/删除单点构造。 */
export function apiPlan(planId: string): Route {
  return `/api/plans/${encodeURIComponent(planId)}` as Route;
}

/** 计划成员集合端点（动态段 [id]）:线性视图读与收纳提交单点构造。 */
export function apiPlanEntries(planId: string): Route {
  return `/api/plans/${encodeURIComponent(planId)}/entries` as Route;
}

/** 计划成员条目端点（动态段 [id]/[entryId]）:移出单点构造。 */
export function apiPlanEntry(planId: string, entryId: string): Route {
  return `/api/plans/${encodeURIComponent(planId)}/entries/${encodeURIComponent(entryId)}` as Route;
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

/** admin 工具组状态端点（动态段 [groupKey]）:组级整体启停唯一通道。 */
export function apiAdminToolGroupState(groupKey: string): Route {
  return `/api/admin/tool-groups/${encodeURIComponent(groupKey)}/state` as Route;
}

/** admin 工具组受影响 agent 端点（动态段 [groupKey]）:禁用确认弹窗反查。 */
export function apiAdminToolGroupAffectedAgents(groupKey: string): Route {
  return `/api/admin/tool-groups/${encodeURIComponent(groupKey)}/affected-agents` as Route;
}

/** admin agent 工具配置端点（动态段 [agentId]）:agent 工具集整组替换。 */
export function apiAdminAgentTools(agentId: string): Route {
  return `/api/admin/agents/${encodeURIComponent(agentId)}/tools` as Route;
}

/** admin agent 发布端点（动态段 [agentId]）:发布/取消发布唯一转换通道。 */
export function apiAdminAgentPublish(agentId: string): Route {
  return `/api/admin/agents/${encodeURIComponent(agentId)}/publish` as Route;
}

/** admin 观测会话调用记录端点（动态段 [sessionId]）:路径形状与会话 id 编码单点构造。 */
export function apiAdminObservabilitySessionCalls(sessionId: string): Route {
  return `/api/admin/observability/sessions/${encodeURIComponent(sessionId)}/calls` as Route;
}

/** 预定义实例化端点(动态段 [presetId]):添加即两步事务唯一通道(AXY-50)。 */
export function apiPresetAgentInstance(presetId: string): Route {
  return `/api/admin/preset-agents/${encodeURIComponent(presetId)}/instance` as Route;
}

/** admin agent 模型绑定端点(动态段 [agentId]):预定义实例白名单换绑唯一通道(AXY-50,BR-03)。 */
export function apiAdminAgentModelBinding(agentId: string): Route {
  return `/api/admin/agents/${encodeURIComponent(agentId)}/model-binding` as Route;
}

/** admin 投送规则端点（动态段 [id]）:更新/删除/启停单点构造。 */
export function apiAdminDispatchRule(ruleId: string): Route {
  return `/api/admin/dispatch-rules/${encodeURIComponent(ruleId)}` as Route;
}

/** admin 投送规则启停端点（动态段 [id]）:启用/停用经确认唯一通道。 */
export function apiAdminDispatchRuleEnabled(ruleId: string): Route {
  return `/api/admin/dispatch-rules/${encodeURIComponent(ruleId)}/enabled` as Route;
}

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
  apiAdminDispatchRule,
  apiAdminDispatchRuleEnabled,
  apiAdminModelConfig,
  apiAdminObservabilitySessionCalls,
  apiAdminTool,
  apiAdminToolAffectedAgents,
  apiAdminToolState,
  apiCalendarEntry,
  apiClassroomCodeName,
  apiPlan,
  apiPlanEntries,
  apiPlanEntry,
  apiTimetableCourse,
} from "@/config/routes";

describe("API_ROUTES 静态端点路径锁定", () => {
  it("路径全集与现行契约逐字一致(改动即有意变更,须同步本测试)", () => {
    expect(API_ROUTES).toEqual({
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
      authRegister: "/api/auth/register",
      bankQuestions: "/api/bank/questions",
      bankRecommended: "/api/bank/recommended",
      bankTree: "/api/bank/tree",
      calendarEntries: "/api/calendar/entries",
      timetableCourses: "/api/calendar/timetable-courses",
      timetableCoursesUpload: "/api/calendar/timetable-courses/upload",
      chatAgents: "/api/chat/agents",
      chatAskUser: "/api/chat/ask-user",
      chatInterrupt: "/api/chat/interrupt",
      classroomCodes: "/api/classroom/codes",
      classroomCodeLastOpened: "/api/classroom/codes/last-opened",
      classroomRun: "/api/classroom/run",
      classroomRunStream: "/api/classroom/run/stream",
      classroomRunInput: "/api/classroom/run/input",
      classroomRunTerminate: "/api/classroom/run/terminate",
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
      presetAgents: "/api/admin/preset-agents",
    });
  });

  it("旧删除确认链路路由词汇已下线(AXY-67 S-21)", () => {
    const keys = Object.keys(API_ROUTES);
    expect(keys).not.toContain("calendarConfirmDelete");
    expect(keys).not.toContain("internalCalendarConfirmRequests");
    expect(keys).not.toContain("internalPlanConfirmRequests");
    expect(keys).not.toContain("internalClassroomConfirmRequests");
    expect(Object.values(API_ROUTES)).not.toContain(
      "/api/calendar/confirm-delete",
    );
  });
});

describe("动态段端点构造(encodeURIComponent 编码单点)", () => {
  it("apiCalendarEntry 编码条目 id 落入日历条目动态段", () => {
    expect(apiCalendarEntry("abc")).toBe("/api/calendar/entries/abc");
    expect(apiCalendarEntry("e/1")).toBe("/api/calendar/entries/e%2F1");
  });

  it("apiTimetableCourse 编码课程 id 落入课表课程动态段(AXY-63)", () => {
    expect(apiTimetableCourse("abc")).toBe(
      "/api/calendar/timetable-courses/abc",
    );
    expect(apiTimetableCourse("c/1")).toBe(
      "/api/calendar/timetable-courses/c%2F1",
    );
  });

  it("apiClassroomCodeName 编码代码 id 落入课堂代码名称动态段(AXY-39 D-09)", () => {
    expect(apiClassroomCodeName("abc")).toBe("/api/classroom/codes/abc/name");
    expect(apiClassroomCodeName("c/1")).toBe("/api/classroom/codes/c%2F1/name");
  });

  it("apiPlan 编码计划 id 落入计划动态段", () => {
    expect(apiPlan("p/1")).toBe("/api/plans/p%2F1");
  });

  it("apiPlanEntries 编码计划 id 落入计划成员动态段", () => {
    expect(apiPlanEntries("p/1")).toBe("/api/plans/p%2F1/entries");
  });

  it("apiPlanEntry 编码计划 id 与条目 id 落入成员动态段", () => {
    expect(apiPlanEntry("p/1", "e/2")).toBe("/api/plans/p%2F1/entries/e%2F2");
  });

  it("apiAdminAgent 编码 agent id 落入 admin agent 动态段", () => {
    expect(apiAdminAgent("a/1")).toBe("/api/admin/agents/a%2F1");
  });

  it("apiAdminModelConfig 编码配置 id 落入 admin 模型配置动态段", () => {
    expect(apiAdminModelConfig("c/1")).toBe("/api/admin/model-configs/c%2F1");
  });

  it("apiAdminObservabilitySessionCalls 编码会话 id 并携带 /calls 后缀", () => {
    expect(apiAdminObservabilitySessionCalls("s/1")).toBe(
      "/api/admin/observability/sessions/s%2F1/calls",
    );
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

  it("apiAdminAgentTools 编码 agent id 并携带 /tools 后缀", () => {
    expect(apiAdminAgentTools("a/1")).toBe("/api/admin/agents/a%2F1/tools");
  });

  it("apiAdminDispatchRule 编码规则 id 落入 admin 投送规则动态段", () => {
    expect(apiAdminDispatchRule("r/1")).toBe("/api/admin/dispatch-rules/r%2F1");
  });

  it("apiAdminDispatchRuleEnabled 编码规则 id 并携带 /enabled 后缀", () => {
    expect(apiAdminDispatchRuleEnabled("r/1")).toBe(
      "/api/admin/dispatch-rules/r%2F1/enabled",
    );
  });
});

import { describe, expect, it } from "vitest";
import { ROUTES, apiBankQuestion } from "@/config/routes";

describe("ROUTES 路由常量（边界 #7）", () => {
  it("路径全集与现行契约一致(管理端六路由:Agent 设置+批改业务绑定+页面背景管理+模型配置+工具管理+AI 观测)", () => {
    expect(ROUTES).toEqual({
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
    });
  });

  it("动态段端点单点构造:apiBankQuestion 编码题目 id", () => {
    expect(apiBankQuestion("q-1")).toBe("/api/bank/questions/q-1");
    expect(apiBankQuestion("a/b")).toBe("/api/bank/questions/a%2Fb");
  });
});

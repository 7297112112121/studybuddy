import { describe, expect, it } from "vitest";
import { ROUTES } from "@/config/routes";

describe("ROUTES 路由常量（边界 #7）", () => {
  it("路径全集与现行契约一致(管理端四路由:页面背景管理+Agent 设置+模型配置+工具管理)", () => {
    expect(ROUTES).toEqual({
      login: "/login",
      register: "/register",
      workbench: "/workbench",
      calendar: "/calendar",
      bank: "/bank",
      classroom: "/classroom",
      practice: "/practice",
      admin: "/admin",
      adminBackground: "/admin/background",
      adminModelConfigs: "/admin/model-configs",
      adminTools: "/admin/tools",
      adminLogin: "/admin/login",
    });
  });
});

import { describe, expect, it } from "vitest";
import { ROUTES } from "@/common/routes";

describe("ROUTES 路由常量（边界 #7）", () => {
  it("路径全集与现行契约一致(管理端三路由:试点轨两路由+工具管理)", () => {
    expect(ROUTES).toEqual({
      login: "/login",
      register: "/register",
      workbench: "/workbench",
      calendar: "/calendar",
      admin: "/admin",
      adminModelConfigs: "/admin/model-configs",
      adminTools: "/admin/tools",
      adminLogin: "/admin/login",
    });
  });
});

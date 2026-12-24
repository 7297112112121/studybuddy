import { defineConfig } from "vitest/config";

/**
 * PM 应用单测配置(对齐 apps/web ADR-0012 形态,PM 期最小集):
 * - resolve.tsconfigPaths 复用 tsconfig `@/*` 别名,应用与测试共享一套解析;
 * - 不开 globals:测试文件显式 import vitest 三件套;
 * - include 锁定 tests/**;接口测试轨(端点直调+真实 PG,接口测试纪律)与
 *   e2e 轨为后续任务(见 plan.md 遗留),本配置暂不承载。
 * - 环境 node:本步红靶为 service/requests/store 行为靶,无 DOM 依赖;
 *   组件交互测试随组件实装再引入 jsdom 轨。
 */
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "tests/endpoint/**", "tests/migrations/**"],
    env: {
      // better-auth 1.7 无 secret 时 betterAuth() 直接抛错;单测导入图
      // 经 barrel 触达 auth 实例,此处注入测试值兜底(对齐接口轨兜底形态)
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET ??
        "unit-test-secret-0123456789abcdef",
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
    },
  },
});

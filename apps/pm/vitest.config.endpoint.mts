import { defineConfig } from "vitest/config";

/**
 * Vitest 接口测试配置(端点直调 + 落库断言,接口测试纪律)。
 * 与单测分轨:真实 PG——globalSetup 经 drizzle migrator 应用 src/db/migrations,
 * 跑前先 `pnpm db:migrate`(迁移由开发者执行);env 兜底与 compose 凭据一致。
 */
try {
  process.loadEnvFile();
} catch {}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    fileParallelism: false,
    include: ["tests/endpoint/**/*.test.ts", "tests/migrations/**/*.test.ts"],
    globalSetup: ["tests/endpoint/global-setup.ts"],
    env: {
      // PM 独立库(独立数据库裁决):只认 PM_DATABASE_URL;不读 DATABASE_URL
      // (本机 shell 全局同名变量指向他库,污染回退链——执行记录 D 修正)
      PM_DATABASE_URL:
        process.env.PM_DATABASE_URL ??
        "postgresql://studybuddy:studybuddy@localhost:5432/studybuddy_pm_w4",
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET ??
        "integration-test-secret-0123456789abcdef",
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
    },
  },
});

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
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgresql://studybuddy:studybuddy@localhost:5432/pm",
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET ??
        "integration-test-secret-0123456789abcdef",
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
    },
  },
});

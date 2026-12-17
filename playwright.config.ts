import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright E2E 配置（ADR-0017）。
 *
 * - 按 Next.js 16.4.6 官方测试指南（node_modules/next/dist/docs/01-app/02-guides/testing/playwright.md）
 *   的 webServer 推荐姿势，对生产构建跑测试：command 先 build 再 start，
 *   Playwright 对 url 探活后才执行用例；
 * - 浏览器矩阵 MVP 仅 Chromium（Firefox/WebKit 按需再加，不做全矩阵门禁）；
 * - CI 中 headless + 失败重试 + 复用已有服务一律关闭（防误连陈旧产物）；
 *   本地 reuseExistingServer 以便开发服务器已在跑时直接复用；
 * - `instant()` helper（@next/playwright）不在 config 层挂载，待有真实
 *   cacheComponents 导航用例时在 spec 中按官方 instant-navigation 指南使用。
 */
// E2E 端口可经 E2E_PORT 覆盖(默认 3000):本机已有服务占用 3000 时,
// E2E_PORT=3100 npm run test:e2e 起独立实例,不干扰既有服务
const e2ePort = process.env.E2E_PORT ?? "3000";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${e2ePort}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run build && npm run start",
    url: `http://localhost:${e2ePort}`,
    // 生产构建探活窗:本机 build 耗时超 Playwright 默认 60s,放宽至 300s
    // (拟真度取舍留痕;CI 构建快,行为不变)
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    env: {
      ...process.env,
      PORT: e2ePort,
      BETTER_AUTH_URL: `http://localhost:${e2ePort}`,
      E2E_RATE_LIMIT: "off",
      // 运行域真依赖(ADR-0043/0044,仅内网):与 spec 探活门控同源默认,
      // Piston 不可达时用例整组跳过,server 侧桥接发起同址可达
      PISTON_URL: process.env.PISTON_URL ?? "http://127.0.0.1:2000",
    },
  },
});

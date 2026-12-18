import { defineConfig, devices } from "@playwright/test";

const e2ePort = process.env.E2E_PORT ?? "3000";
const e2eWorkers = Number(
  process.env.E2E_WORKERS ?? (process.env.CI ? "4" : "2"),
);
const e2ePrebuilt = process.env.E2E_SKIP_BUILD === "1";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: e2eWorkers,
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
    command: e2ePrebuilt ? "npm run start" : "npm run build && npm run start",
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

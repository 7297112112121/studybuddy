/**
 * 演示专用临时配置(审查员旁观慢速回放,不入提交):
 * 沿用主配置全部口径,仅注入 slowMo 让每个 Playwright 动作间隔 1 秒。
 */
import { defineConfig } from "@playwright/test";

import baseConfig from "./playwright.config";

export default defineConfig({
  ...baseConfig,
  workers: 1,
  use: {
    ...(baseConfig.use ?? {}),
    launchOptions: {
      ...(baseConfig.use?.launchOptions ?? {}),
      slowMo: 1000,
    },
  },
});

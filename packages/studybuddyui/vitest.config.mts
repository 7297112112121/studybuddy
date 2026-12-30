import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/**
 * @studybuddy/ui 组件库单测配置：jsdom + @vitejs/plugin-react，
 * 测试与实现同置（src/components/<组件>/<组件>.test.tsx）。
 * 不开 globals：测试文件显式从 vitest 导入（对齐 apps/web 约定）。
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});

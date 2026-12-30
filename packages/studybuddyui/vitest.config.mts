import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/**
 * @studybuddy/ui 组件库单测配置：jsdom + @vitejs/plugin-react，测试收拢
 * tests/unit/（镜像 apps/web、apps/pm 目录风格），src 内经 @/ 别名引用。
 * 不开 globals：测试文件显式从 vitest 导入（对齐 apps/web 约定）。
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**"],
  },
});

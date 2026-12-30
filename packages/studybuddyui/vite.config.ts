import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * 组件预览 dev-only 配置：root 指 preview/（入口 index.html），只服务
 * `pnpm dev:ui` 本地过眼，不进 exports、不进 tsconfig 门禁、不进包产物。
 * 组件与样式全部直引 src/ 真源，零复制。
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  root: "preview",
});

import type { NextConfig } from "next";

/**
 * PM 应用(ITEM-1 内容纳管)Next 配置:对齐 apps/web 主干约定(静态类型化路由、
 * standalone 自托管、cacheComponents、Tailwind 4 turbopack),无 i18n(D-12)。
 */
const nextConfig: NextConfig = {
  // UI 组件库 workspace 包（TS 源码直出）须经 transpilePackages 编译
  transpilePackages: ["@studybuddy/ui"],
  typedRoutes: true,
  output: "standalone",
  cacheComponents: true,
  // 关闭 AGENTS.md 自动生成/升级提醒(experimental.agentUpgrade,开发者裁定)
  experimental: {
    agentUpgrade: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

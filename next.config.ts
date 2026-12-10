import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

/**
 * next-intl 插件（ADR-0010）：请求级 i18n 配置（语言协商与文案装配）落
 * src/share/i18n/request.ts（share 横切能力目录），插件默认探测路径不再命中，
 * 须显式传路径。
 */
const withNextIntl = createNextIntlPlugin("./src/share/i18n/request.ts");

const nextConfig: NextConfig = {
  // 静态类型化路由：从 app/ 目录结构生成路由联合（.next/types/routes.d.ts，
  // 含 API route handlers），端点路径字面量经 next 的 Route 类型在编译期校验
  typedRoutes: true,
  // 自托管部署形态（ADR-0016）：standalone 输出最小 server.js 运行产物，
  // 供多阶段 Dockerfile 打包；构建期不注入环境变量，运行时注入实现单镜像多环境
  output: "standalone",
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);

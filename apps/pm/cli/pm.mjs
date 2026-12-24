#!/usr/bin/env node
/**
 * PM CLI 入口(ITEM-3,D-06):`pnpm --filter pm cli -- <command>`。
 * 子命令:pull / commit / link / config;配置缺失或令牌无效一律走引导
 * (BR-03/BR-05),不输出堆栈。
 */
import { loadConfig } from "./config.mjs";
import { invalidTokenGuide, missingConfigGuide } from "./guide.mjs";

/**
 * 命令分发:argv[0] 为子命令名;未知命令输出用法。
 * @param {string[]} argv
 * @returns {Promise<number>} 进程退出码(0 成功;引导性失败 1)
 */
export async function main(argv) {
  void argv;
  // TODO(ITEM-3): 分发 pull/commit/link/config;pull/commit 先 loadConfig,
  // 缺失→missingConfigGuide 输出并退出 1;UNAUTHORIZED→invalidTokenGuide
  void loadConfig;
  void invalidTokenGuide;
  void missingConfigGuide;
  throw new Error("NOT_IMPLEMENTED: main");
}

// 直接执行时入口(被 import 时不动)
import { pathToFileURL } from "node:url";

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}

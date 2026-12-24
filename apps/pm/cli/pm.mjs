#!/usr/bin/env node
/**
 * PM CLI 入口(ITEM-3,D-06):`pnpm --filter pm cli <command>`。
 * 子命令:pull / commit / link / config;配置缺失或令牌无效一律走引导
 * (BR-03/BR-05),不输出堆栈。
 */
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

import { loadConfig, saveConfig } from "./config.mjs";
import { invalidTokenGuide, missingConfigGuide } from "./guide.mjs";
import { commit } from "./sync-commit.mjs";
import { pull } from "./sync-pull.mjs";

const USAGE = [
  "用法:pnpm --filter pm cli <command>",
  "  config --server-url <地址> --token <令牌>  写入配置",
  "  pull                                       拉取全部纳管文件",
  "  commit                                     提交本地改动",
  "  link                                       工作树软链主树投影",
].join("\n");

/** git 仓库公共目录(工作树反查主树根);resolve 而非 join——
 * common-dir 可能返回绝对路径(如 C:/...),join 不重置盘符会拼出 <wt>\C:\...(AC-4 验收缺陷)。 */
function mainTreeRoot(cwd) {
  const common = execFileSync("git", ["rev-parse", "--git-common-dir"], {
    cwd,
    encoding: "utf8",
  }).trim();
  return resolve(cwd, common, "..");
}

/** 结果摘要输出:逐文件一行,收尾汇总。 */
function printPullResult(result) {
  for (const line of result.written) console.log(`写入 ${line}`);
  for (const line of result.skipped)
    console.log(`跳过(本地已改动,未覆盖) ${line}`);
  for (const line of result.deleted) console.log(`删除(服务端已删) ${line}`);
  for (const line of result.keep)
    console.log(`保留(本地已改动,服务端已删) ${line}`);
  console.log(
    `完成:写入 ${result.written.length},跳过 ${result.skipped.length},删除 ${result.deleted.length},保留 ${result.keep.length}`,
  );
}

function printCommitResult(result) {
  for (const item of result.committed)
    console.log(`已提交 ${item.path}(version ${item.version})`);
  for (const item of result.failed)
    console.log(`未提交 ${item.path}:${item.reason}`);
  console.log(
    `完成:提交 ${result.committed.length},未提交 ${result.failed.length}`,
  );
}

/**
 * 命令分发:argv[0] 为子命令名;未知命令输出用法。
 * @param {string[]} argv
 * @returns {Promise<number>} 进程退出码(0 成功;引导性失败 1)
 */
export async function main(argv) {
  const command = argv[0];
  const repoRoot = process.cwd();
  if (command === "config") {
    const get = (flag) => {
      const index = argv.indexOf(flag);
      return index >= 0 ? argv[index + 1] : undefined;
    };
    const serverUrl = get("--server-url");
    const token = get("--token");
    if (!serverUrl || !token) {
      console.error(`config 需要 --server-url 与 --token。\n${USAGE}`);
      return 1;
    }
    await saveConfig({ serverUrl: serverUrl.replace(/\/+$/, ""), token });
    console.log(`配置已写入 ~/.studybuddy/.pm/config.json`);
    return 0;
  }
  if (command === "pull" || command === "commit") {
    const config = await loadConfig();
    if (!config) {
      console.error(missingConfigGuide(command));
      return 1;
    }
    const opts = {
      serverUrl: config.serverUrl,
      token: config.token,
      repoRoot,
    };
    try {
      const result = command === "pull" ? await pull(opts) : await commit(opts);
      if (command === "pull") {
        printPullResult(result);
      } else {
        printCommitResult(result);
      }
      return 0;
    } catch (error) {
      if (/** @type {{code?: string}} */ (error).code === "UNAUTHORIZED") {
        console.error(invalidTokenGuide());
        return 1;
      }
      console.error(
        `执行失败:${error instanceof Error ? error.message : String(error)}`,
      );
      return 1;
    }
  }
  if (command === "link") {
    try {
      const result = await import("./link.mjs").then((m) =>
        m.link({ mainRoot: mainTreeRoot(repoRoot), worktreeRoot: repoRoot }),
      );
      for (const dir of result.linked) console.log(`软链已建立 ${dir} → 主树`);
      return 0;
    } catch (error) {
      console.error(
        `link 未执行:${error instanceof Error ? error.message : String(error)}`,
      );
      return 1;
    }
  }
  console.error(`未知命令:${command ?? "(空)"}\n${USAGE}`);
  return 1;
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

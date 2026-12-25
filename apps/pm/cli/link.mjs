/**
 * 工作树软链(ITEM-3,D-04/BR-08):主树投影存在即 fs.symlink(Windows 目
 * 录 junction),无网络请求(C-05)。壳化后仓库仅目录壳,投影目录为
 * gitignore 工作副本,壳化前的 git 跟踪检测已删(ITEM-3 L-05,开发者裁决)。
 */
import { lstat, mkdir, readdir, rm, symlink } from "node:fs/promises";
import { dirname, join } from "node:path";

import { loadState } from "./state.mjs";

const PROJECTION_DIRS = ["docs", ".agents"];

/**
 * 递归判定目标目录是否为纯壳:全部内容为子目录(递归纯壳)或 .gitkeep。
 * 壳化工作树常态即纯壳,可整体替换为链接;壳外真实内容仍受保护。
 */
async function isShellOnly(target) {
  for (const name of await readdir(target)) {
    const child = join(target, name);
    if (name === ".gitkeep") continue;
    const stat = await lstat(child);
    if (stat.isDirectory()) {
      if (!(await isShellOnly(child))) return false;
    } else {
      return false;
    }
  }
  return true;
}

/**
 * 软链建立:主树 docs/ 与 .agents/ → 工作树同径目录链接(junction)。
 * 前置检测:主树投影存在(基线非空);工作树目标为纯壳或不存在。
 * @param {{ mainRoot: string, worktreeRoot: string }} opts
 * @returns {Promise<{ linked: string[] }>} 已建立软链的目录名
 */
export async function link(opts) {
  const state = await loadState(opts.mainRoot);
  if (Object.keys(state.files).length === 0) {
    throw new Error("主树尚无本地投影:请先在主树运行 pull,再执行 link。");
  }
  /** @type {string[]} */
  const linked = [];
  for (const dir of PROJECTION_DIRS) {
    const source = join(opts.mainRoot, dir);
    const target = join(opts.worktreeRoot, dir);
    const existing = await lstat(target).catch(() => null);
    if (existing) {
      if (existing.isDirectory() && !existing.isSymbolicLink()) {
        // 壳化后新建工作树的目标目录是纯壳(仅子目录与 .gitkeep)——视为
        // 可整体替换;含壳外真实内容仍拒绝覆盖。
        if (!(await isShellOnly(target))) {
          throw new Error(
            `${dir}/ 已存在且含壳标记之外的内容,link 拒绝覆盖:请手工确认后清理。`,
          );
        }
      }
      await rm(target, { force: true, recursive: true });
    }
    await mkdir(dirname(target), { recursive: true });
    await symlink(
      source,
      target,
      process.platform === "win32" ? "junction" : "dir",
    );
    linked.push(dir);
  }
  return { linked };
}

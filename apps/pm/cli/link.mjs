/**
 * 工作树软链(ITEM-3,D-04/BR-08):本地检测通过后 fs.symlink(Windows 目
 * 录 junction),无网络请求;主树无投影或目标含 git 跟踪文件时拒绝(C-05)。
 */
import { execFileSync } from "node:child_process";
import { lstat, mkdir, readdir, rm, symlink } from "node:fs/promises";
import { dirname, join } from "node:path";

import { loadState } from "./state.mjs";

const PROJECTION_DIRS = ["docs", ".agents"];

/** 目标目录 git 跟踪文件检测(壳化防护,B-01);非 git 上下文按无跟踪处理。 */
function trackedFiles(worktreeRoot, target) {
  try {
    const out = execFileSync("git", ["ls-files", "--", target], {
      cwd: worktreeRoot,
      encoding: "utf8",
    });
    return out.split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * 软链建立:主树 docs/ 与 .agents/ → 工作树同径目录链接(junction)。
 * 前置检测:主树投影存在(基线非空);工作树目标不含 git 跟踪文件。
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
    const tracked = trackedFiles(opts.worktreeRoot, dir);
    if (tracked.length > 0) {
      throw new Error(
        `${dir}/ 下存在 git 跟踪文件(${tracked.length} 个):仓库尚未壳化,link 拒绝执行——壳化由部署侧完成后重试。`,
      );
    }
    const source = join(opts.mainRoot, dir);
    const target = join(opts.worktreeRoot, dir);
    const existing = await lstat(target).catch(() => null);
    if (existing) {
      if (existing.isDirectory() && !existing.isSymbolicLink()) {
        const remaining = (await readdir(target)).length;
        if (remaining > 0) {
          throw new Error(
            `${dir}/ 已存在且非空,link 拒绝覆盖:请手工确认后清理。`,
          );
        }
      }
      await rm(target, { force: true });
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

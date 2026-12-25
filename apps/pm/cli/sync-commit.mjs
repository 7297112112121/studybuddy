/**
 * 提交(ITEM-3,D-02/BR-07):逐文件 POST /api/sync/commit,单文件失败不中断,
 * 收尾逐文件列明;仅上传既有 entry 的文件改动(Boundary-3:新文件 NOT_FOUND
 * 引导管理端先建);成功文件刷新基线指纹(BR-06)。
 * 投影扫描范围=纳管范围(A-3):docs/ 全部 + .agents/rules/ + .agents/skills/。
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

import { fingerprint, loadState, saveState } from "./state.mjs";

/**
 * 改动集选取(纯函数):基线指纹与当前内容不一致(或缺失)的文件入选。
 * @param {Record<string, string>} localContents 投影相对路径→当前内容
 * @param {{ files: Record<string, BaselineFile> }} state
 * @returns {Promise<string[]>} 待提交相对路径列表
 */
export async function selectChangedFiles(localContents, state) {
  const changed = [];
  for (const [relativePath, content] of Object.entries(localContents)) {
    const base = state.files[relativePath];
    if (!base || (await fingerprint(content)) !== base.hash) {
      changed.push(relativePath);
    }
  }
  return changed;
}

const SCAN_ROOTS = [
  "docs",
  join(".agents", "rules"),
  join(".agents", "prompt"),
  join(".agents", "mcp"),
  join(".agents", "skills"),
];

/** 递归收集纳管目录下的文件相对路径(扫描范围固定,不读 git)。 */
async function collectLocalContents(repoRoot) {
  /** @type {Record<string, string>} */
  const contents = {};
  for (const root of SCAN_ROOTS) {
    const absoluteRoot = join(repoRoot, root);
    /** @type {string[]} */
    const stack = [absoluteRoot];
    while (stack.length > 0) {
      const current = stack.pop();
      let entries;
      try {
        entries = await readdir(current, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const item of entries) {
        const absolute = join(current, item.name);
        if (item.isDirectory()) {
          stack.push(absolute);
        } else if (item.isFile()) {
          const rel = relative(repoRoot, absolute).split(sep).join("/");
          contents[rel] = await readFile(absolute, "utf8");
        }
      }
    }
  }
  return contents;
}

/**
 * 全量提交:selectChangedFiles → 逐文件 POST /api/sync/commit(dir,name,path,
 * content,version)→ 成功刷指纹;返回 { committed, failed } 逐文件结果。
 * 单文件失败不中断(BR-07);无基线文件归 failed 引导管理端先建(Boundary-3)。
 * @param {{ serverUrl: string, token: string, repoRoot: string }} opts
 */
export async function commit(opts) {
  const state = await loadState(opts.repoRoot);
  const localContents = await collectLocalContents(opts.repoRoot);
  const changed = await selectChangedFiles(localContents, state);

  /** @type {{ path: string, version: number }[]} */
  const committed = [];
  /** @type {{ path: string, reason: string }[]} */
  const failed = [];
  const baseline = { ...state.files };
  for (const relativePath of changed) {
    // 从 baseline 读(随同条目提交刷新),state.files 是轮次开始时的快照
    const base = baseline[relativePath];
    if (!base) {
      failed.push({
        path: relativePath,
        reason: "管理端不存在对应内容项,请先在管理端创建后再提交",
      });
      continue;
    }
    let body;
    try {
      const response = await fetch(`${opts.serverUrl}/api/sync/commit`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${opts.token}`,
        },
        body: JSON.stringify({
          dir: base.dir,
          name: base.name,
          path: base.path,
          content: localContents[relativePath],
          version: base.version,
        }),
      });
      body = await response.json();
    } catch (error) {
      failed.push({
        path: relativePath,
        reason: `服务不可达:${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }
    if (body?.ok) {
      baseline[relativePath] = {
        ...base,
        hash: await fingerprint(localContents[relativePath]),
        version: body.data.version,
      };
      // 版本戳是条目级:本文件提交已推进条目版本,同条目其余文件基线版本
      // 同步刷新,避免同轮次后续文件带旧版本被服务端拒(CONCURRENT_CONFLICT)。
      for (const [siblingPath, sibling] of Object.entries(baseline)) {
        if (
          siblingPath !== relativePath &&
          sibling.dir === base.dir &&
          sibling.name === base.name
        ) {
          baseline[siblingPath] = { ...sibling, version: body.data.version };
        }
      }
      committed.push({ path: relativePath, version: body.data.version });
    } else {
      failed.push({ path: relativePath, reason: body?.error ?? "SAVE_FAILED" });
    }
  }
  await saveState(opts.repoRoot, { files: baseline });
  return { committed, failed };
}

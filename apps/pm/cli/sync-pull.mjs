/**
 * 拉取(ITEM-3,D-01):GET /api/sync/pull → 逐文件三态落盘。
 * 改动判定与镜像删除语义(Boundary-1/4):未改→写并刷指纹;已改→跳过列提示
 * (BR-01);服务端已删+未改→删本地;本地新文件→不动。
 * 投影路径映射与导出快照同构(A-3):doc → dir/name.md;package → dir/name/包内路径。
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { fingerprint, loadState, saveState } from "./state.mjs";

/**
 * 单文件落盘决策(纯函数,C-03/Boundary-4)。
 * @param {{ serverHas: boolean, localExists: boolean, localChanged: boolean }} s
 * @returns {"write"|"skip"|"delete"|"keep"}
 *   serverHas+未改(或本地无)→write;serverHas+已改→skip;
 *   !serverHas+未改→delete;!serverHas+已改→keep(本地新文件同 keep)
 */
export function decideAction(s) {
  if (s.serverHas) {
    return s.localExists && s.localChanged ? "skip" : "write";
  }
  return s.localExists && s.localChanged ? "keep" : "delete";
}

/** 投影响应形见 feature/content/validation.ts SyncPullSnapshot(ITEM-7 真名:doc=dir/真实文件名)。 */
function projectionPath(dir, name, entryType, filePath) {
  return entryType === "doc"
    ? `${dir}/${filePath}`
    : `${dir}/${name}/${filePath}`;
}

/** 服务端失败折算:错误码挂 code 供 main 分支引导(BR-05)。 */
async function fetchSnapshot(serverUrl, token) {
  let response;
  try {
    response = await fetch(`${serverUrl}/api/sync/pull`, {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch (error) {
    throw new Error(
      `服务不可达:${serverUrl}(${error instanceof Error ? error.message : String(error)})`,
    );
  }
  const body = await response.json().catch(() => undefined);
  if (!body?.ok) {
    const error = new Error(body?.error ?? "LOAD_FAILED");
    error.code = body?.error ?? "LOAD_FAILED";
    throw error;
  }
  return body.data;
}

/**
 * 全量拉取:调端点→逐文件 decideAction 落盘→成功写盘/删除后刷新基线
 * (BR-06);返回 { written, skipped, deleted, keep } 逐文件结果摘要。
 * @param {{ serverUrl: string, token: string, repoRoot: string }} opts
 */
export async function pull(opts) {
  const snapshot = await fetchSnapshot(opts.serverUrl, opts.token);
  const state = await loadState(opts.repoRoot);
  const baseline = { ...state.files };

  /** @type {Record<string, { content: string, dir: string, name: string, path: string, version: number, type: string }>} */
  const serverFiles = {};
  for (const entry of snapshot.entries) {
    for (const f of entry.files) {
      // 按条目类型投影(ITEM-7 真名):doc=单文件 <dir>/<真实文件名>;package=多文件 <dir>/<name>/<path>。
      // 硬编码 "doc" 曾把包内文件全部压平到同一 .md 相互覆盖(部署验证期发现);
      // type 缺省按 doc 兜底(旧服务端快照无 type 字段)。
      serverFiles[
        projectionPath(entry.dir, entry.name, entry.type ?? "doc", f.path)
      ] = {
        content: f.content,
        dir: entry.dir,
        name: entry.name,
        path: f.path,
        version: entry.version,
      };
    }
  }

  /** @type {string[]} */
  const written = [];
  /** @type {string[]} */
  const skipped = [];
  /** @type {string[]} */
  const deleted = [];
  /** @type {string[]} */
  const keep = [];
  const paths = new Set([
    ...Object.keys(serverFiles),
    ...Object.keys(baseline),
  ]);
  for (const relative of paths) {
    const server = serverFiles[relative];
    const localPath = join(opts.repoRoot, relative);
    let localExists = true;
    let localContent;
    try {
      localContent = await readFile(localPath, "utf8");
    } catch {
      localExists = false;
    }
    const base = baseline[relative];
    const localChanged = localExists
      ? !base || (await fingerprint(localContent)) !== base.hash
      : false;
    const action = decideAction({
      serverHas: server !== undefined,
      localExists,
      localChanged,
    });
    if (action === "write" && server) {
      await mkdir(dirname(localPath), { recursive: true });
      await writeFile(localPath, server.content, "utf8");
      baseline[relative] = {
        hash: await fingerprint(server.content),
        dir: server.dir,
        name: server.name,
        path: server.path,
        version: server.version,
      };
      written.push(relative);
    } else if (action === "skip") {
      skipped.push(relative);
    } else if (action === "delete") {
      await rm(localPath, { force: true });
      delete baseline[relative];
      deleted.push(relative);
    } else {
      keep.push(relative);
    }
  }
  await saveState(opts.repoRoot, { files: baseline });
  return { written, skipped, deleted, keep };
}

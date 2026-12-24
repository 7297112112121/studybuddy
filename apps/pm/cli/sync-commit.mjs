/**
 * 提交(ITEM-3,D-02/BR-07):逐文件 POST /api/sync/commit,单文件失败不中断,
 * 收尾逐文件列明;仅上传既有 entry 的文件改动(Boundary-3:新文件 NOT_FOUND
 * 引导管理端先建);成功文件刷新基线指纹(BR-06)。
 */
import { fingerprint, loadState } from "./state.mjs";

/**
 * 改动集选取(纯函数):基线指纹与当前内容不一致(或缺失)的文件入选。
 * @param {Record<string, string>} localContents 投影相对路径→当前内容
 * @param {{ files: Record<string, { hash: string, dir: string, name: string, path: string, version: number> }> }} state
 * @returns {string[]} 待提交相对路径列表
 */
export function selectChangedFiles(localContents, state) {
  void localContents;
  void state;
  // TODO(ITEM-3): 逐文件 fingerprint 比对基线
  throw new Error("NOT_IMPLEMENTED: selectChangedFiles");
}

/**
 * 全量提交:selectChangedFiles → 逐文件 POST /api/sync/commit(dir,name,path,
 * content,version)→ 成功刷指纹;返回 { committed, failed } 逐文件结果。
 * @param {{ serverUrl: string, token: string, repoRoot: string }} opts
 */
export async function commit(opts) {
  void opts;
  // TODO(ITEM-3): 读基线与本地内容 → 逐文件提交 → 收尾刷新
  throw new Error("NOT_IMPLEMENTED: commit");
}

// 供 JSDoc 类型引用(运行时无副作用)
void fingerprint;
void loadState;

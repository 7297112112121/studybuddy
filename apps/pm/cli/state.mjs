/**
 * 本地基线状态(ITEM-3,D-05):仓库根 .pm/state.json 逐文件 SHA-256 指纹
 * +entry version+投影路径;指纹缺失按已改动保守处理(C-03/TR-04)。
 */
import { join } from "node:path";

export const STATE_REL_PATH = join(".pm", "state.json");

/**
 * @typedef {{ hash: string, dir: string, name: string, path: string, version: number }} BaselineFile
 */
/** @typedef {{ files: Record<string, BaselineFile> }} BaselineState */

/** 内容指纹:SHA-256 十六进制摘要。 */
export async function fingerprint(content) {
  void content;
  // TODO(ITEM-3): node:crypto createHash("sha256")
  throw new Error("NOT_IMPLEMENTED: fingerprint");
}

/** 读基线;文件缺失返回 { files: {} }(空投影语义)。 */
export async function loadState(repoRoot) {
  void repoRoot;
  // TODO(ITEM-3): 读 repoRoot/.pm/state.json,缺失归空态
  throw new Error("NOT_IMPLEMENTED: loadState");
}

/** 写基线(仅拉取写盘成功或提交成功后调用,BR-06)。 */
export async function saveState(repoRoot, state) {
  void repoRoot;
  void state;
  // TODO(ITEM-3): 写 .pm/state.json(.pm 目录不存在先建)
  throw new Error("NOT_IMPLEMENTED: saveState");
}

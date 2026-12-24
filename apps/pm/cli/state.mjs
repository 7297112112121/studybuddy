/**
 * 本地基线状态(ITEM-3,D-05):仓库根 .pm/state.json 逐文件 SHA-256 指纹
 * +entry version+投影路径;指纹缺失按已改动保守处理(C-03/TR-04)。
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export const STATE_REL_PATH = join(".pm", "state.json");

/**
 * @typedef {{ hash: string, dir: string, name: string, path: string, version: number }} BaselineFile
 */
/** @typedef {{ files: Record<string, BaselineFile> }} BaselineState */

/** 内容指纹:SHA-256 十六进制摘要。 */
export async function fingerprint(content) {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

/** 读基线;文件缺失或解析失败返回 { files: {} }(空投影语义)。 */
export async function loadState(repoRoot) {
  try {
    const raw = await readFile(join(repoRoot, STATE_REL_PATH), "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.files === "object" && parsed.files !== null) {
      return parsed;
    }
  } catch {
    // 缺失/损坏归空态
  }
  return { files: {} };
}

/** 写基线(仅拉取写盘成功或提交成功后调用,BR-06)。 */
export async function saveState(repoRoot, state) {
  const target = join(repoRoot, STATE_REL_PATH);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

/**
 * 拉取(ITEM-3,D-01):GET /api/sync/pull → 逐文件三态落盘。
 * 改动判定与镜像删除语义(Boundary-1/4):未改→写并刷指纹;已改→跳过列提示
 * (BR-01);服务端已删+未改→删本地;本地新文件→不动。
 */
import { fingerprint } from "./state.mjs";

/**
 * 单文件落盘决策(纯函数,C-03/Boundary-4)。
 * @param {{ serverHas: boolean, localExists: boolean, localChanged: boolean }} s
 * @returns {"write"|"skip"|"delete"|"keep"}
 *   serverHas+未改(或本地无)→write;serverHas+已改→skip;
 *   !serverHas+未改→delete;!serverHas+已改→keep(本地新文件同 keep)
 */
export function decideAction(s) {
  void s;
  // TODO(ITEM-3): 按上表四分支返回
  throw new Error("NOT_IMPLEMENTED: decideAction");
}

/**
 * 全量拉取:调端点→逐文件 decideAction 落盘→成功写盘/删除后刷新基线
 * (BR-06);返回 { written, skipped, deleted, keep } 逐文件结果摘要。
 * @param {{ serverUrl: string, token: string, repoRoot: string }} opts
 */
export async function pull(opts) {
  void opts;
  // TODO(ITEM-3): fetch(serverUrl + "/api/sync/pull", Bearer) → 判定落盘 → saveState
  throw new Error("NOT_IMPLEMENTED: pull");
}

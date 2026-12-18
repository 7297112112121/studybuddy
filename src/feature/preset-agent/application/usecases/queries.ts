/**
 * 预定义域读用例:定义文件清单 × 来源登记表(当前管理员在册行)合并
 * 出 added/agentId 视图(BR-02 已添加判定真源)。读失败语义交契约切面。
 */
import type { PresetAgentView } from "@/feature/preset-agent/validation";

/** 预定义清单合并读:文件清单(校验剔除后)× 登记表在册行(实现归编码期)。 */
export async function listPresetAgents(
  userId: string,
): Promise<PresetAgentView[]> {
  // TODO(AXY-50 编码期):parsePresetRegistry → 按 userId 查登记表 →
  // 合并 added/agentId(保文件定义顺序)返回。
  throw new Error("NOT_IMPLEMENTED");
}

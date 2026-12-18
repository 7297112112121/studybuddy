/**
 * 预定义域写用例:实例化添加(两步事务式,BR-02 防重)与白名单换绑
 * (BR-03 唯一变更通道)。失败语义:防重冲突/目标缺失抛域契约码
 * (ApiError),框架创建失败回滚登记行后原样上抛交切面归一。
 */
import type { PresetErrorCode } from "@/feature/preset-agent/error";
import type { PresetAgentModelBindingUpdateInput } from "@/feature/preset-agent/validation";

/** 添加回执。 */
export type PresetAddResult = { agentId: string };

/**
 * 实例化添加:①登记表 INSERT(presetId+userId 唯一约束抢占,冲突 →
 * PRESET_ALREADY_ADDED)②框架创建(快照内容,属主=当前管理员会话)→
 * 回填 agentId;②失败回滚①行(实现归编码期)。
 */
export async function addPresetInstance(input: {
  presetId: string;
  userId: string;
  cookie: string;
}): Promise<PresetAddResult> {
  // TODO(AXY-50 编码期):唯一约束抢占 → share/ai agent-client 创建 →
  // 回填;②失败删①行;PRESET_MISSING 指向定义文件缺失标识。
  throw new Error("NOT_IMPLEMENTED");
}

/**
 * 白名单换绑:登记表校验(是预定义实例 → 否则 PRESET_NOT_INSTANCE;
 * 属主=当前管理员 → 否则公共码 FORBIDDEN)→ model-config 域既有绑定
 * 写逻辑更新绑定表(实现归编码期)。
 */
export async function updatePresetAgentModelBinding(input: {
  agentId: string;
  modelConfigId: string;
  userId: string;
}): Promise<void> {
  // TODO(AXY-50 编码期):登记表行存在且属主一致 → 复用 model-config
  // 绑定写逻辑;非预定义实例抛 PRESET_NOT_INSTANCE,非属主抛 FORBIDDEN。
  throw new Error("NOT_IMPLEMENTED");
}

/** 删除清理臂:按框架 agent id 删登记行,释放防重允许重加(BR-05)。 */
export async function deletePresetRegistryByAgent(
  agentId: string,
): Promise<void> {
  // TODO(AXY-50 编码期):DELETE FROM preset_agent_registry WHERE agent_id;
  // 幂等,行不存在即无效果;由既有 admin 删除链 service 调用。
  throw new Error("NOT_IMPLEMENTED");
}

/** 域码再导出:service 抛错方与端点壳同源引用。 */
export type { PresetErrorCode };

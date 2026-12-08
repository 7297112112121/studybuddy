/**
 * 工具域写路径服务:mcp 工具创建/编辑、启用/禁用(禁用即物理踢出,
 * 同事务删关联)、agent 工具配置整组替换(事务内行锁校验启用门控);
 * 管理操作经 pino 留痕(谁、何时、影响哪些 agent)。
 */
import { eq } from "drizzle-orm";

import { db } from "@/common/db";
import { API_ERROR, ApiError } from "@/common/error";
import { tool } from "@/db/schema";
import type {
  AdminAgentToolsUpdateInput,
  AdminToolCreateInput,
  AdminToolStateInput,
  AdminToolUpdateInput,
  AdminToolView,
} from "@/validation/admin";

/** 作用:创建 mcp 工具——名称唯一预检(重复归一输入无效)→ 可选鉴权
 *  凭据写入框架凭据存储(属主=当前管理员)→ 工具行落库(默认禁用,
 *  业务裁决);仅 mcp 可经本入口创建。 */
export async function createMcpTool(
  input: AdminToolCreateInput,
  ownerId: string,
  cookie: string,
): Promise<AdminToolView> {
  // TODO(实现):名称唯一预检 → 凭据写入(adminCreateCredential,凭据
  //   类型判别值待实现期定)→ tool 行 insert(enabled=false)→ 视图
  throw new Error("NotImplementedError");
}

/** 作用:编辑工具元数据——行未命中归一缺失码;key 与分类不可改
 *  (契约层已剔除),凭据留空 = 保留旧值。 */
export async function updateTool(
  toolId: string,
  input: AdminToolUpdateInput,
  cookie: string,
): Promise<AdminToolView> {
  // TODO(实现):findToolById 未命中归一 NOT_FOUND → 凭据补旧值链
  //   (对齐 updateModelConfig)→ update 行 → 视图
  throw new Error("NotImplementedError");
}

/**
 * 作用:启用/禁用工具。启用直接置位(绑定不复原,业务裁决:重新启用
 * 需逐 agent 重新配置);禁用在同事务内先删全部 agent_tool_binding 关联
 * (禁用即物理踢出)再置位——存在绑定且未携带确认(confirmKick)即拒绝
 * (TOOL_KICK_REQUIRED,确认弹窗的服务端防线);操作留痕含受影响 agent。
 */
export async function setToolState(
  toolId: string,
  input: AdminToolStateInput,
  operatorId: string,
): Promise<AdminToolView> {
  return db.transaction(async (tx) => {
    // 事务内行锁:门控状态判定与踢出写同锁串行(规则 1 原子校验同源)
    const [row] = await tx
      .select()
      .from(tool)
      .where(eq(tool.id, toolId))
      .for("update");
    if (row === undefined) {
      throw new ApiError(API_ERROR.NOT_FOUND);
    }
    if (input.enabled) {
      // TODO(实现):置 enabled=true,updatedAt;留痕(操作者、工具名)
      throw new Error("NotImplementedError");
    }
    // TODO(实现):查绑定数 → 绑定存在且 !confirmKick → ApiError(TOOL_KICK_REQUIRED);
    //   确认链:删除该工具全部 agent_tool_binding 行 → 置 enabled=false →
    //   留痕(操作者、工具名、受影响 agentId 清单)→ 回视图
    throw new Error("NotImplementedError");
  });
}

/**
 * 作用:agent 工具配置整组替换——事务内对入参全部工具行加行锁,逐一
 * 校验存在(TOOL_MISSING)与启用(TOOL_DISABLED,规则 1 门控的 DB 层
 * 原子校验),通过后删除旧绑定、整组写入新绑定;agent 存在性由 admin
 * agent 更新链保证(本端点挂在 agent 资源下)。
 */
export async function updateAgentTools(
  agentId: string,
  input: AdminAgentToolsUpdateInput,
  operatorId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const toolIds = [...new Set(input.toolIds)];
    // TODO(实现):SELECT ... FOR UPDATE 逐 id 锁行(空入参跳过);
    //   缺失 → ApiError(TOOL_MISSING);任一 !enabled → ApiError(TOOL_DISABLED);
    //   delete agentToolBinding where agentId → 批量 insert 新绑定 →
    //   留痕(操作者、agentId、绑定工具清单)
    throw new Error("NotImplementedError");
  });
}

/** 作用:受影响 agent 清单——绑定 agentId 经框架 agent 端点补全名称
 *  (agent 名真源在框架存储,平台库只持 id),供禁用确认弹窗。 */
export async function listAffectedAgents(
  toolId: string,
  cookie: string,
): Promise<{ agentId: string; agentName: string }[]> {
  // TODO(实现):listAffectedAgentIds(toolId) → adminListAgents(cookie)
  //   按 id 过滤取 name;未命中(绑定残留防御臂)以 agentId 兜底占位
  throw new Error("NotImplementedError");
}

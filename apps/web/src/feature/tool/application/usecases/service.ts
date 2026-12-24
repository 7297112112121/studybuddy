/**
 * 工具域写路径服务:mcp 工具创建/编辑、启用/禁用(禁用即物理踢出,
 * 同事务删关联)、agent 工具配置整组替换(事务内行锁校验启用门控);
 * 管理操作经 pino 留痕(谁、何时、影响哪些 agent)。
 */
import { eq, inArray } from "drizzle-orm";

import {
  adminCreateCredential,
  adminListAgents,
  adminUpdateCredential,
} from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { db } from "@/config/db";
import { logger } from "@/config/logger";
import { API_ERROR, ApiError } from "@/config/error";
import { agentToolBinding, tool } from "@/db/schema";
import {
  findToolById,
  listAffectedAgentIds,
  rowToView,
} from "@/feature/tool/application/usecases/queries";
import { toolGroupDisplayName } from "@/feature/tool/domain/tool-groups";
import {
  TOOL_CATEGORY_INTERNAL,
  TOOL_CATEGORY_MCP,
  TOOL_GROUP_WEB_SEARCH,
  type AdminToolCreateInput,
  type AdminToolGroupView,
  type AdminToolStateInput,
  type AdminToolUpdateInput,
  type AdminToolView,
} from "@/feature/tool/validation";
import { type AdminAgentToolsUpdateInput } from "@/feature/admin/validation";

/** 作用:创建 mcp 工具——名称唯一预检(重复归一输入无效)→ 工具行落库
 *  (默认禁用,业务裁决)。凭据链延后(计划修正登记:合并约定未定,
 *  credentialId 列保留,随真实 MCP 案例回归)。 */
export async function createMcpTool(
  input: AdminToolCreateInput,
  ownerId: string,
): Promise<AdminToolView> {
  const duplicate = await db
    .select({ id: tool.id })
    .from(tool)
    .where(eq(tool.name, input.name))
    .limit(1);
  if (duplicate.length > 0) {
    throw new ApiError(API_ERROR.INVALID_INPUT);
  }
  const [row] = await db
    .insert(tool)
    .values({
      category: TOOL_CATEGORY_MCP,
      name: input.name,
      description: input.description,
      isTeamDeveloped: input.isTeamDeveloped,
      connectionConfig: input.connectionConfig,
      ownerId,
      enabled: false,
    })
    .returning();
  return rowToView(row);
}

/** 作用:编辑工具元数据——行未命中归一缺失码;key 与分类不可改
 *  (契约层已剔除),凭据列不动。 */
export async function updateTool(
  toolId: string,
  input: AdminToolUpdateInput,
): Promise<AdminToolView> {
  const row = await findToolById(toolId);
  if (row === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const [updated] = await db
    .update(tool)
    .set({
      name: input.name ?? row.name,
      description: input.description ?? row.description,
      isTeamDeveloped: input.isTeamDeveloped ?? row.isTeamDeveloped,
      connectionConfig: input.connectionConfig ?? row.connectionConfig,
      updatedAt: new Date(),
    })
    .where(eq(tool.id, toolId))
    .returning();
  return rowToView(updated);
}

/** 联网搜索工具密钥的框架凭据展示名。 */
const WEB_SEARCH_CREDENTIAL_NAME = "联网搜索";

/**
 * 作用:保存联网搜索工具密钥——仅联网搜索工具组可写,经框架凭据存储
 * 创建/更新后回写同组工具行 credentialId/ownerId;空串保留已配置旧值,
 * 首次为空拒绝;审计日志不含密钥明文。
 */
export async function saveToolCredential(
  toolId: string,
  apiKey: string,
  ownerId: string,
  cookie: string,
): Promise<AdminToolView> {
  const row = await findToolById(toolId);
  if (row === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  if (
    row.category !== TOOL_CATEGORY_INTERNAL ||
    row.toolGroupKey !== TOOL_GROUP_WEB_SEARCH
  ) {
    throw new ApiError(API_ERROR.INVALID_INPUT);
  }
  const trimmed = apiKey.trim();
  if (trimmed === "") {
    if (row.credentialId === null) {
      throw new ApiError(API_ERROR.INVALID_INPUT);
    }
    return rowToView(row);
  }
  let credentialId = row.credentialId;
  if (credentialId === null) {
    const created = await adminCreateCredential(
      {
        type: "deepseek_credential",
        name: WEB_SEARCH_CREDENTIAL_NAME,
        apiKey: trimmed,
      },
      cookie,
    );
    credentialId = created.id;
  } else {
    await adminUpdateCredential(
      credentialId,
      {
        type: "deepseek_credential",
        name: WEB_SEARCH_CREDENTIAL_NAME,
        apiKey: trimmed,
      },
      cookie,
    );
  }
  const updatedRows = await db
    .update(tool)
    .set({ credentialId, ownerId, updatedAt: new Date() })
    .where(eq(tool.toolGroupKey, TOOL_GROUP_WEB_SEARCH))
    .returning();
  const updated = updatedRows.find((item) => item.id === toolId) ?? row;
  logger.info(
    {
      operatorId: ownerId,
      toolId,
      toolGroupKey: TOOL_GROUP_WEB_SEARCH,
      credentialId,
    },
    "联网搜索密钥已配置",
  );
  return rowToView(updated);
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
      const [enabled] = await tx
        .update(tool)
        .set({ enabled: true, updatedAt: new Date() })
        .where(eq(tool.id, toolId))
        .returning();
      logger.info(
        { operatorId, toolId, toolName: row.name, affectedAgentIds: [] },
        "工具启用",
      );
      return rowToView(enabled);
    }
    const affected = await tx
      .select({ agentId: agentToolBinding.agentId })
      .from(agentToolBinding)
      .where(eq(agentToolBinding.toolId, toolId));
    if (affected.length > 0 && !input.confirmKick) {
      throw new ApiError(AI_ERROR.TOOL_KICK_REQUIRED);
    }
    await tx
      .delete(agentToolBinding)
      .where(eq(agentToolBinding.toolId, toolId));
    const [disabled] = await tx
      .update(tool)
      .set({ enabled: false, updatedAt: new Date() })
      .where(eq(tool.id, toolId))
      .returning();
    logger.info(
      {
        operatorId,
        toolId,
        toolName: row.name,
        affectedAgentIds: affected.map((entry) => entry.agentId),
      },
      "工具禁用(踢出)",
    );
    return rowToView(disabled);
  });
}

/**
 * 作用:agent 工具配置整组替换——事务内对入参全部工具行加行锁,逐一
 * 校验存在(TOOL_MISSING)与启用(TOOL_DISABLED,规则 1 门控的 DB 层
 * 原子校验),组员行经整组原子性校验(同组成员必须整组出现或整组缺席,
 * BR-5)后删除旧绑定、整组写入新绑定;agent 存在性由 admin agent 更新链
 * 保证(本端点挂在 agent 资源下)。
 */
export async function updateAgentTools(
  agentId: string,
  input: AdminAgentToolsUpdateInput,
  operatorId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const toolIds = [...new Set(input.toolIds)];
    const locked: {
      id: string;
      enabled: boolean;
      toolGroupKey: string | null;
    }[] = [];
    for (const id of toolIds) {
      const [row] = await tx
        .select({
          id: tool.id,
          enabled: tool.enabled,
          toolGroupKey: tool.toolGroupKey,
        })
        .from(tool)
        .where(eq(tool.id, id))
        .for("update");
      if (row === undefined) {
        throw new ApiError(AI_ERROR.TOOL_MISSING);
      }
      if (!row.enabled) {
        throw new ApiError(AI_ERROR.TOOL_DISABLED);
      }
      locked.push(row);
    }
    // 入参覆盖到的组键读全量成员,部分出现即拒绝(校验不过无写副作用)
    const groupKeys = [
      ...new Set(
        locked
          .map((row) => row.toolGroupKey)
          .filter((key): key is string => key !== null),
      ),
    ];
    if (groupKeys.length > 0) {
      const groupRows = await tx
        .select({ id: tool.id, toolGroupKey: tool.toolGroupKey })
        .from(tool)
        .where(inArray(tool.toolGroupKey, groupKeys));
      assertToolGroupIntegrity(toolIds, groupRows);
    }
    await tx
      .delete(agentToolBinding)
      .where(eq(agentToolBinding.agentId, agentId));
    if (toolIds.length > 0) {
      await tx
        .insert(agentToolBinding)
        .values(toolIds.map((id) => ({ agentId, toolId: id })));
    }
    logger.info(
      { operatorId, agentId, toolIds: locked.map((row) => row.id) },
      "agent 工具集替换",
    );
  });
}

/** 作用:受影响 agent 清单——绑定 agentId 经框架 agent 端点补全名称
 *  (agent 名真源在框架存储,平台库只持 id),供禁用确认弹窗;未命中
 *  (绑定残留防御臂)以 agentId 兜底占位。载荷形对齐 wire 契约
 *  adminToolAffectedAgentsSchema({agents:[...]})。 */
export async function listAffectedAgents(
  toolId: string,
  cookie: string,
): Promise<{ agents: { agentId: string; agentName: string }[] }> {
  const row = await findToolById(toolId);
  if (row === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const agentIds = await listAffectedAgentIds(toolId);
  const agents = await adminListAgents(cookie);
  const nameById = new Map(agents.map((agent) => [agent.id, agent.name]));
  return {
    agents: agentIds.map((agentId) => ({
      agentId,
      agentName: nameById.get(agentId) ?? agentId,
    })),
  };
}

/**
 * 作用:工具组级整体启停——组键查成员行加行锁(无成员即 NOT_FOUND);
 * 停用在事务内先反查绑定(存在绑定且未带 confirmKick 即
 * TOOL_KICK_REQUIRED,确认弹窗服务端防线同单工具)再删成员全部关联、
 * 成员行整组翻转;启用整组置位。
 */
export async function setToolGroupState(
  groupKey: string,
  input: AdminToolStateInput,
  operatorId: string,
): Promise<AdminToolGroupView> {
  return db.transaction(async (tx) => {
    const members = await tx
      .select()
      .from(tool)
      .where(eq(tool.toolGroupKey, groupKey))
      .for("update");
    if (members.length === 0) {
      throw new ApiError(API_ERROR.NOT_FOUND);
    }
    const memberIds = members.map((member) => member.id);
    if (input.enabled) {
      for (const member of members) {
        await tx
          .update(tool)
          .set({ enabled: true, updatedAt: new Date() })
          .where(eq(tool.id, member.id))
          .returning();
      }
      logger.info(
        {
          operatorId,
          groupKey,
          memberToolIds: memberIds,
          affectedAgentIds: [],
        },
        "工具组启用",
      );
      return groupView(groupKey, memberIds, true);
    }
    const affected = await tx
      .select({ agentId: agentToolBinding.agentId })
      .from(agentToolBinding)
      .where(inArray(agentToolBinding.toolId, memberIds))
      .for("update");
    if (affected.length > 0 && !input.confirmKick) {
      throw new ApiError(AI_ERROR.TOOL_KICK_REQUIRED);
    }
    await tx
      .delete(agentToolBinding)
      .where(inArray(agentToolBinding.toolId, memberIds));
    for (const member of members) {
      await tx
        .update(tool)
        .set({ enabled: false, updatedAt: new Date() })
        .where(eq(tool.id, member.id))
        .returning();
    }
    logger.info(
      {
        operatorId,
        groupKey,
        memberToolIds: memberIds,
        affectedAgentIds: affected.map((entry) => entry.agentId),
      },
      "工具组停用(踢出)",
    );
    return groupView(groupKey, memberIds, false);
  });
}

/** 作用:工具组受影响 agent 反查——绑定任一成员工具的 agent 清单
 *  (名称经框架端点补全,同单工具先例),供组停用确认弹窗。 */
export async function listToolGroupAffectedAgents(
  groupKey: string,
  cookie: string,
): Promise<{ agents: { agentId: string; agentName: string }[] }> {
  const members = await db
    .select({ id: tool.id })
    .from(tool)
    .where(eq(tool.toolGroupKey, groupKey));
  if (members.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const memberIds = members.map((member) => member.id);
  const rows = await db
    .select({ agentId: agentToolBinding.agentId })
    .from(agentToolBinding)
    .where(inArray(agentToolBinding.toolId, memberIds));
  const agentIds = [...new Set(rows.map((row) => row.agentId))];
  const agents = await adminListAgents(cookie);
  const nameById = new Map(agents.map((agent) => [agent.id, agent.name]));
  return {
    agents: agentIds.map((agentId) => ({
      agentId,
      agentName: nameById.get(agentId) ?? agentId,
    })),
  };
}

/**
 * 作用:agent 工具配置整组原子性校验(BR-5)——按入参工具行的组键
 * 判定:同组成员必须整组出现或整组缺席,部分出现即抛
 * TOOL_GROUP_PARTIAL;非组成员不受约束。
 */
export function assertToolGroupIntegrity(
  selectedToolIds: string[],
  tools: { id: string; toolGroupKey: string | null }[],
): void {
  const selected = new Set(selectedToolIds);
  const membersByGroup = new Map<string, string[]>();
  for (const row of tools) {
    if (row.toolGroupKey === null) continue;
    const memberIds = membersByGroup.get(row.toolGroupKey) ?? [];
    memberIds.push(row.id);
    membersByGroup.set(row.toolGroupKey, memberIds);
  }
  for (const memberIds of membersByGroup.values()) {
    const present = memberIds.filter((id) => selected.has(id));
    if (present.length > 0 && present.length < memberIds.length) {
      throw new ApiError(AI_ERROR.TOOL_GROUP_PARTIAL);
    }
  }
}

/** 作用:组视图组装(成员行 + 一致启停值 + 值域展示名)。 */
function groupView(
  groupKey: string,
  memberToolIds: string[],
  enabled: boolean,
): AdminToolGroupView {
  return {
    groupKey,
    name: toolGroupDisplayName(groupKey),
    memberToolIds,
    enabled,
  };
}

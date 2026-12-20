/**
 * 工具域读路径服务:工具清单、受影响 agent 反查与 python 装配取数的
 * 唯一入口(统一接口读端点与内部服务级端点共引)。
 */
import { and, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { agentToolBinding, tool } from "@/db/schema";
import type {
  AdminToolView,
  McpConnectionConfig,
  ToolCategory,
} from "@/feature/tool/validation";
import type { ToolAssembly } from "@/feature/tool/validation";

/** 行 → 管理视图:凭据只回执是否已关联,连接配置原样回显。 */
export function rowToView(row: typeof tool.$inferSelect): AdminToolView {
  return {
    id: row.id,
    category: row.category as ToolCategory,
    key: row.key,
    name: row.name,
    description: row.description,
    enabled: row.enabled,
    toolGroupKey: row.toolGroupKey,
    isTeamDeveloped: row.isTeamDeveloped,
    connectionConfig: (row.connectionConfig ??
      null) as AdminToolView["connectionConfig"],
    hasCredential: row.credentialId !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 作用:列全量工具清单(管理页取数用),按分类与名称排序。 */
export async function listTools(): Promise<AdminToolView[]> {
  const rows = await db.select().from(tool).orderBy(tool.category, tool.name);
  return rows.map(rowToView);
}

/** 作用:反查绑定指定工具的 agent id 清单(禁用确认弹窗用)。 */
export async function listAffectedAgentIds(toolId: string): Promise<string[]> {
  const rows = await db
    .select({ agentId: agentToolBinding.agentId })
    .from(agentToolBinding)
    .where(eq(agentToolBinding.toolId, toolId));
  return rows.map((row) => row.agentId);
}

/** 作用:取指定 agent 的当前绑定工具 id 清单(原始绑定,不做启用过滤,
 *  禁用工具绑定由消费方自行剔除)。 */
export async function listAgentToolIds(agentId: string): Promise<string[]> {
  const rows = await db
    .select({ toolId: agentToolBinding.toolId })
    .from(agentToolBinding)
    .where(eq(agentToolBinding.agentId, agentId));
  return rows.map((row) => row.toolId);
}

/** 作用:取指定 agent 的已启用绑定工具装配清单(python 工厂消费):
 *  internal → 注册表 key;mcp → 连接配置 + 凭据引用(密钥不经过本读)。 */
export async function listToolAssembly(agentId: string): Promise<ToolAssembly> {
  const rows = await db
    .select({
      category: tool.category,
      key: tool.key,
      name: tool.name,
      connectionConfig: tool.connectionConfig,
      credentialId: tool.credentialId,
    })
    .from(agentToolBinding)
    .innerJoin(tool, eq(agentToolBinding.toolId, tool.id))
    .where(and(eq(agentToolBinding.agentId, agentId), eq(tool.enabled, true)));

  const tools = rows.map((row) =>
    row.category === "internal"
      ? {
          kind: "internal" as const,
          key: row.key ?? "",
          ...(row.credentialId !== null
            ? { credentialId: row.credentialId }
            : {}),
        }
      : {
          kind: "mcp" as const,
          name: row.name,
          connectionConfig: row.connectionConfig as McpConnectionConfig,
          credentialId: row.credentialId,
        },
  );
  return { tools };
}

/** 作用:按 id 取单条工具行(服务层写路径复用)。 */
export async function findToolById(
  toolId: string,
): Promise<typeof tool.$inferSelect | undefined> {
  const [row] = await db
    .select()
    .from(tool)
    .where(eq(tool.id, toolId))
    .limit(1);
  return row;
}

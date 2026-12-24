/**
 * tool 域校验单一真源:工具界限与分类值域(规则常量)、工具管理请求/
 * 响应 wire 契约,及工具装配清单出参契约(python 反查);连接配置入表,
 * 鉴权凭据只持框架凭据引用。
 */
import { z } from "zod";

export const TOOL_NAME_MAX = 100;
export const TOOL_DESCRIPTION_MAX = 2000;

/**
 * 工具组业务键值域(AXY-35):同组成员行共享组键,组级整体启停——
 * 管理员配置与 agent 绑定提交均整组出现或整组缺席,不可单勾(语义在
 * service 入口校验,词汇在此);绑定关系仍按行落 agent_tool_binding。
 */
export const TOOL_GROUP_CALENDAR_CRUD = "calendar_crud";
export const TOOL_GROUP_WEB_SEARCH = "web_search";
export const toolGroupKeys = [
  TOOL_GROUP_CALENDAR_CRUD,
  TOOL_GROUP_WEB_SEARCH,
] as const;
export type ToolGroupKey = (typeof toolGroupKeys)[number];

/** 工具分类值域:internal=系统内部工具(随发版种子),mcp=mcp工具(表单录入)。 */
export const TOOL_CATEGORY_INTERNAL = "internal";
export const TOOL_CATEGORY_MCP = "mcp";
export const toolCategories = [
  TOOL_CATEGORY_INTERNAL,
  TOOL_CATEGORY_MCP,
] as const;
export type ToolCategory = (typeof toolCategories)[number];

/**
 * mcp 连接配置判别联合(裁决:连接入表,鉴权凭据只持框架凭据引用);
 * 敏感 header/env 值应入凭据 payload,本契约只约束形状不做密钥识别。
 */
export const mcpConnectionConfigSchema = z.discriminatedUnion("transport", [
  z.object({
    transport: z.literal("streamable_http"),
    url: z.string().min(1),
    headers: z.record(z.string(), z.string()).optional(),
  }),
  z.object({
    transport: z.literal("stdio"),
    command: z.string().min(1),
    args: z.array(z.string()).optional(),
    env: z.record(z.string(), z.string()).optional(),
  }),
]);
export type McpConnectionConfig = z.infer<typeof mcpConnectionConfigSchema>;

/** 工具管理视图(wire 出参):连接配置回显,凭据只回执是否已关联。 */
export const adminToolViewSchema = z.object({
  id: z.string(),
  category: z.enum(toolCategories),
  key: z.string().nullable(),
  name: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  // 组成员回显组键,非组成员为 null
  toolGroupKey: z.string().nullable(),
  isTeamDeveloped: z.boolean(),
  connectionConfig: mcpConnectionConfigSchema.nullable(),
  hasCredential: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminToolView = z.infer<typeof adminToolViewSchema>;
export const adminToolViewsSchema = z.array(adminToolViewSchema);

/** mcp 工具创建入参(业务裁决:内部工具不提供新增,category 固定 mcp)。 */
export const adminToolCreateSchema = z.object({
  name: z.string().trim().min(1).max(TOOL_NAME_MAX),
  description: z.string().trim().max(TOOL_DESCRIPTION_MAX).default(""),
  isTeamDeveloped: z.boolean().default(false),
  connectionConfig: mcpConnectionConfigSchema,
});
export type AdminToolCreateInput = z.infer<typeof adminToolCreateSchema>;

/** 工具编辑入参:key 与分类不可改(改 key 等于换实现,业务裁决)。 */
export const adminToolUpdateSchema = z.object({
  name: z.string().trim().min(1).max(TOOL_NAME_MAX).optional(),
  description: z.string().trim().max(TOOL_DESCRIPTION_MAX).optional(),
  isTeamDeveloped: z.boolean().optional(),
  connectionConfig: mcpConnectionConfigSchema.optional(),
  // 联网搜索内部工具密钥(AXY-58):仅联网搜索工具组可用;缺省或空串 =
  // 保留旧值,首次配置由提交门要求非空。
  apiKey: z.string().trim().optional(),
});
export type AdminToolUpdateInput = z.infer<typeof adminToolUpdateSchema>;

/**
 * 启用/禁用入参:禁用即物理踢出(业务裁决);confirmKick 为确认弹窗
 * 的服务端防线——禁用存在绑定的工具未携带确认即拒绝(TOOL_KICK_REQUIRED)。
 */
export const adminToolStateSchema = z.object({
  enabled: z.boolean(),
  confirmKick: z.boolean().default(false),
});
export type AdminToolStateInput = z.infer<typeof adminToolStateSchema>;

/** 禁用前受影响 agent 清单(确认弹窗载荷;agent 名经框架端点补全)。 */
export const adminToolAffectedAgentsSchema = z.object({
  agents: z.array(z.object({ agentId: z.string(), agentName: z.string() })),
});
export type AdminToolAffectedAgents = z.infer<
  typeof adminToolAffectedAgentsSchema
>;

/**
 * 工具组视图(wire 出参):管理员配置界面组行载荷——组级整体启停
 * (S-12)与 agent 工具配置组级勾选(S-13)共用;enabled 为成员一致
 * 状态(组成员启停联动,组内恒一致)。
 */
export const adminToolGroupViewSchema = z.object({
  groupKey: z.string().min(1),
  name: z.string().min(1),
  memberToolIds: z.array(z.string().min(1)),
  enabled: z.boolean(),
});
export type AdminToolGroupView = z.infer<typeof adminToolGroupViewSchema>;
export const adminToolGroupViewsSchema = z.array(adminToolGroupViewSchema);

/** 工具装配清单:内部读端点成功载荷——python extra_agent_tools 工厂
 *  按 agent 取已启用绑定工具;internal 持注册表 key,mcp 持连接配置与
 *  凭据引用(密钥由 python 经框架凭据存储就地解析,不经本端点)。 */
export const toolAssemblySchema = z.object({
  tools: z.array(
    z.union([
      z.object({
        kind: z.literal("internal"),
        key: z.string(),
        // 联网搜索内部工具凭据引用(密钥不进本端点);未配置时缺省/空。
        credentialId: z.string().nullable().optional(),
      }),
      z.object({
        kind: z.literal("mcp"),
        name: z.string(),
        connectionConfig: mcpConnectionConfigSchema,
        credentialId: z.string().nullable(),
      }),
    ]),
  ),
});

export type ToolAssembly = z.infer<typeof toolAssemblySchema>;

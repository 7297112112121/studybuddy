/**
 * internal 域响应(出参)wire 契约单一真源:python 侧服务级读端点载荷;
 * 服务级令牌守卫在端点 handler 内自守卫,不经统一契约切面变体。
 */
import { z } from "zod";

import {
  mcpConnectionConfigSchema,
  positionViewSchema,
} from "@/validation/admin";

/** 平台 agent 属主清单:内部读端点成功载荷(role=admin 且未封禁)。 */
export const agentOwnersSchema = z.object({
  ownerIds: z.array(z.string()),
});

export type AgentOwners = z.infer<typeof agentOwnersSchema>;

/** 平台凭据引用清单:内部读端点成功载荷——模型配置行关联的框架凭据
 *  引用(ownerId=凭据属主管理员),python 跨属主策略消费。 */
export const platformCredentialRefsSchema = z.object({
  refs: z.array(
    z.object({
      ownerId: z.string(),
      credentialId: z.string(),
    }),
  ),
});

export type PlatformCredentialRefs = z.infer<
  typeof platformCredentialRefsSchema
>;

/** 工具装配清单:内部读端点成功载荷——python extra_agent_tools 工厂
 *  按 agent 取已启用绑定工具;internal 持注册表 key,mcp 持连接配置与
 *  凭据引用(密钥由 python 经框架凭据存储就地解析,不经本端点)。 */
export const toolAssemblySchema = z.object({
  tools: z.array(
    z.union([
      z.object({ kind: z.literal("internal"), key: z.string() }),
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

/** 职位清单:内部读端点成功载荷——python 职位读取工具消费,仅管理员
 *  配置的职位(不含用户级角色)。 */
export const internalPositionsSchema = z.object({
  positions: z.array(positionViewSchema),
});

export type InternalPositions = z.infer<typeof internalPositionsSchema>;

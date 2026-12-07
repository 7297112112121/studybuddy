/**
 * internal 域响应(出参)wire 契约单一真源:python 侧服务级读端点载荷;
 * 服务级令牌守卫在端点 handler 内自守卫,不经统一契约切面变体。
 */
import { z } from "zod";

/** 平台 agent 属主清单:内部读端点成功载荷(role=admin 且未封禁)。 */
export const agentOwnersSchema = z.object({
  ownerIds: z.array(z.string()),
});

export type AgentOwners = z.infer<typeof agentOwnersSchema>;

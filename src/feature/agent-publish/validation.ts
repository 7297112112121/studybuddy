/**
 * agent-publish 域校验单一真源:发布/取消发布入参契约与批改业务绑定
 * 读写契约(AXY-51)。
 */
import { z } from "zod";

/** 发布/取消发布入参:布尔开关即唯一转换通道,重复提交幂等无效果。 */
export const adminAgentPublishSchema = z.object({
  published: z.boolean(),
});

export type AdminAgentPublishInput = z.infer<typeof adminAgentPublishSchema>;

/** 批改绑定写端点入参契约(AXY-51):目标 agent id(落定前 BR-01 校验)。 */
export const gradingBindingUpdateSchema = z.object({
  agentId: z.string().min(1),
});
export type GradingBindingUpdateInput = z.infer<
  typeof gradingBindingUpdateSchema
>;

/** 绑定状态:unbound=无绑定行(出厂回退);invalid=绑定行指向 agent 已删
 *  或未发布(读面运行时推定,不回写);bound=已绑定有效 agent。 */
export const gradingBindingStateSchema = z.enum([
  "unbound",
  "bound",
  "invalid",
]);

/** 绑定状态视图:invalid 且 agent 已删时 agentName 不可解析(可选)。 */
export const gradingBindingStateViewSchema = z.object({
  state: gradingBindingStateSchema,
  agentId: z.string().optional(),
  agentName: z.string().optional(),
});
export type GradingBindingStateView = z.infer<
  typeof gradingBindingStateViewSchema
>;

/** 可选清单条目:全平台已发布 agent(proposal D-02,不分属主)。 */
export const gradingBindingOptionViewSchema = z.object({
  agentId: z.string(),
  agentName: z.string(),
});
export type GradingBindingOptionView = z.infer<
  typeof gradingBindingOptionViewSchema
>;

/** 绑定读/写端点响应视图:绑定状态 + 可选清单(写端点成功回刷新后视图)。 */
export const gradingBindingViewSchema = z.object({
  binding: gradingBindingStateViewSchema,
  options: z.array(gradingBindingOptionViewSchema),
});
export type GradingBindingView = z.infer<typeof gradingBindingViewSchema>;

/** agent 记忆开关状态视图（AXY-57）：内部读端点载荷，缺行/预定义实例按 false。 */
export const agentMemoryStateSchema = z.object({
  memoryEnabled: z.boolean(),
});
export type AgentMemoryState = z.infer<typeof agentMemoryStateSchema>;

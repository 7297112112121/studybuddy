/**
 * 上下文用量事件契约(USER-1):python 逐模型调用(仅 chat 来源)汇出输入
 * /输出 token,经会话事件流 CUSTOM 事件到达 SSE 加工层;加工层经回调做
 * 增量累计后,以 transient data part 驱动前端气泡即时更新;不入消息历史。
 * 触发端点订阅带游标,只重放本轮事件,逐调用事件恰好投递一次。
 */
import { z } from "zod";

/** python 会话事件流 CUSTOM 事件名(与 agent-service 侧常量逐字对齐)。 */
export const CONTEXT_USAGE_EVENT = "context_usage";

/**
 * python 逐调用用量载荷:callId 为模型调用标识(留痕对齐观测快照);
 * inputTokens 为该调用输入 token(增量基准,随调用次序单调),
 * outputTokens 为该调用输出 token。
 */
export const contextUsageEventPayloadSchema = z.object({
  callId: z.string().min(1),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
});
export type ContextUsageEventPayload = z.infer<
  typeof contextUsageEventPayloadSchema
>;

/** UI data part 类型(AI SDK UI message stream 线上词汇,data- 前缀)。 */
export const CHAT_CONTEXT_USAGE_PART = "data-context-usage";

/**
 * UI 用量部件载荷:usedTokens 为会话累计消耗(服务端增量累计后的真值);
 * contextLimit 为当前 agent 绑定模型上下文上限,解析失败为 null
 * (前端按未配上限呈现,不计百分比)。
 */
export const chatContextUsageDataSchema = z.object({
  usedTokens: z.number().int().nonnegative(),
  contextLimit: z.number().int().nonnegative().nullable(),
});
export type ChatContextUsageData = z.infer<typeof chatContextUsageDataSchema>;

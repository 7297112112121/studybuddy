/**
 * AgentScope 会话事件流的消费面(零镜像):只收打字机文本链路与回复
 * 端点事件,字段保持 python wire 原形(snake_case);不在并集中的事件
 * 解析不过,由转换器静默跳过。
 */
import { z } from "zod";

export const agentEventSchema = z.union([
  z.object({ type: z.literal("REPLY_START"), reply_id: z.string() }),
  z.object({ type: z.literal("TEXT_BLOCK_START"), block_id: z.string() }),
  z.object({
    type: z.literal("TEXT_BLOCK_DELTA"),
    block_id: z.string(),
    delta: z.string(),
  }),
  z.object({ type: z.literal("TEXT_BLOCK_END"), block_id: z.string() }),
  z.object({
    type: z.literal("REPLY_END"),
    reply_id: z.string(),
    finished_reason: z.string(),
  }),
  z.object({
    type: z.literal("CUSTOM"),
    name: z.string(),
    value: z.record(z.string(), z.unknown()),
  }),
]);

export type AgentEvent = z.infer<typeof agentEventSchema>;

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
  // 外部工具待执行(AskUser 挂起:tool_call.input 为 JSON 字符串)
  z.object({
    type: z.literal("REQUIRE_EXTERNAL_EXECUTION"),
    reply_id: z.string(),
    tool_calls: z.array(
      z.object({
        type: z.literal("tool_call").optional(),
        id: z.string(),
        name: z.string(),
        input: z.string(),
      }),
    ),
  }),
  // 外部执行结果回传后的工具结果收尾(success/interrupted 等)
  z.object({
    type: z.literal("TOOL_RESULT_END"),
    reply_id: z.string(),
    tool_call_id: z.string(),
    state: z.string(),
    metadata: z.unknown().optional(),
  }),
  // 续流回放的外部执行结果事件
  z.object({
    type: z.literal("EXTERNAL_EXECUTION_RESULT"),
    reply_id: z.string(),
    execution_results: z.array(
      z.object({
        type: z.literal("tool_result").optional(),
        id: z.string(),
        name: z.string(),
        output: z.unknown().optional(),
        state: z.string(),
        metadata: z.unknown().optional(),
      }),
    ),
  }),
]);

export type AgentEvent = z.infer<typeof agentEventSchema>;

/**
 * 观测域校验单一真源:模型调用快照写入契约、管理员只读视图契约、
 * 来源/完整性/缺失项枚举与保留天数常量。请求/响应 wire 契约与后端
 * usecase/route 签名同源对齐。
 */
import { z } from "zod";

/** 观测来源:对话 / 简答批改 / 长期记忆提取(生成式模型调用覆盖范围)。 */
export const OBSERVABILITY_SOURCES = ["chat", "grading", "memory"] as const;
export type ObservabilitySource = (typeof OBSERVABILITY_SOURCES)[number];

/** 模型调用记录完整性状态:完整 / 不完整(终态)。 */
export const MODEL_CALL_STATUSES = ["complete", "incomplete"] as const;
export type ModelCallStatus = (typeof MODEL_CALL_STATUSES)[number];

/** 缺失项:显式区分「未采集到」与「实际不存在」。 */
export const MODEL_CALL_MISSING_PARTS = [
  "input",
  "toolDefinitions",
  "output",
  "finishReason",
] as const;
export type ModelCallMissingPart = (typeof MODEL_CALL_MISSING_PARTS)[number];

/** 保留期限:默认保留 30 天(D-06)。 */
export const OBSERVABILITY_RETENTION_DAYS = 30;

/** 技术默认长度上限(建议,待确认):标识类字段防异常载荷,内容块不设上限。 */
export const OBSERVABILITY_CALL_ID_MAX = 200;
export const OBSERVABILITY_SESSION_KEY_MAX = 300;
export const OBSERVABILITY_USER_ID_MAX = 200;
export const OBSERVABILITY_AGENT_ID_MAX = 200;
export const OBSERVABILITY_MODEL_MAX = 200;
export const OBSERVABILITY_FINISH_REASON_MAX = 100;

/** 输入/历史消息内容块(含系统设定、思考、工具调用与工具结果、附件数据)。 */
const contextBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("thinking"), text: z.string() }),
  z.object({
    type: z.literal("tool_call"),
    id: z.string(),
    name: z.string(),
    input: z.unknown(),
  }),
  z.object({
    type: z.literal("tool_result"),
    toolCallId: z.string(),
    name: z.string().nullable(),
    content: z.unknown(),
  }),
  z.object({
    type: z.literal("data"),
    mediaType: z.string().nullable(),
    payload: z.unknown(),
  }),
]);

/** 输入消息:角色 + 有序内容块。 */
export const contextMessageSchema = z.object({
  role: z.enum(["system", "user", "assistant", "tool"]),
  blocks: z.array(contextBlockSchema),
});
export type ContextMessage = z.infer<typeof contextMessageSchema>;

/** 工具定义:模型调用实际收到的工具描述与参数 schema。 */
export const toolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  parameters: z.unknown(),
});
export type ToolDefinition = z.infer<typeof toolDefinitionSchema>;

/** 模型输出块:思考 / 文本 / 工具调用。 */
const outputBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("thinking"), text: z.string() }),
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({
    type: z.literal("tool_call"),
    id: z.string(),
    name: z.string(),
    input: z.unknown(),
  }),
]);
export type OutputBlock = z.infer<typeof outputBlockSchema>;

/** 输入快照:消息集合与工具定义;缺采集项为 null,实际不存在为 []。 */
export const modelCallInputSchema = z.object({
  messages: z.array(contextMessageSchema).nullable(),
  toolDefinitions: z.array(toolDefinitionSchema).nullable(),
});
export type ModelCallInput = z.infer<typeof modelCallInputSchema>;

/** 输出快照:输出块集合与结束原因;缺采集项为 null。 */
export const modelCallOutputSchema = z.object({
  blocks: z.array(outputBlockSchema).nullable(),
  finishReason: z.string().max(OBSERVABILITY_FINISH_REASON_MAX).nullable(),
});
export type ModelCallOutput = z.infer<typeof modelCallOutputSchema>;

/**
 * 用量计数写入契约:非负整数(建议,待确认);缺失或非法输入归一为 null,
 * 不阻断快照其余字段写入(BR-02)。
 */
const usageTokenCountSchema = z
  .number()
  .int()
  .nonnegative()
  .nullable()
  .catch(null);

/**
 * 模型调用快照写入契约:agent-service 内部上报载荷。
 * 不变量:complete 当且仅当 missingParts 为空;缺失项与对应字段 null 一一对应。
 */
export const modelCallSnapshotSchema = z
  .object({
    callId: z.string().min(1).max(OBSERVABILITY_CALL_ID_MAX),
    source: z.enum(OBSERVABILITY_SOURCES),
    sessionKey: z.string().min(1).max(OBSERVABILITY_SESSION_KEY_MAX),
    userId: z.string().min(1).max(OBSERVABILITY_USER_ID_MAX),
    agentId: z.string().min(1).max(OBSERVABILITY_AGENT_ID_MAX).nullable(),
    model: z.string().min(1).max(OBSERVABILITY_MODEL_MAX),
    startedAt: z.iso.datetime(),
    completedAt: z.iso.datetime().nullable(),
    inputTokens: usageTokenCountSchema,
    outputTokens: usageTokenCountSchema,
    status: z.enum(MODEL_CALL_STATUSES),
    missingParts: z.array(z.enum(MODEL_CALL_MISSING_PARTS)),
    input: modelCallInputSchema.nullable(),
    output: modelCallOutputSchema.nullable(),
  })
  .superRefine((value, ctx) => {
    const missing = new Set(value.missingParts);
    if (missing.size !== value.missingParts.length) {
      ctx.addIssue({
        code: "custom",
        path: ["missingParts"],
        message: "admin.error.observabilityDuplicateMissingPart",
      });
    }
    const expectMissing = (part: ModelCallMissingPart, isMissing: boolean) => {
      if (missing.has(part) !== isMissing) {
        ctx.addIssue({
          code: "custom",
          path: ["missingParts"],
          message: "admin.error.observabilityMissingPartMismatch",
        });
      }
    };
    expectMissing("input", value.input?.messages == null);
    expectMissing("toolDefinitions", value.input?.toolDefinitions == null);
    expectMissing("output", value.output?.blocks == null);
    expectMissing("finishReason", value.output?.finishReason == null);
    const isComplete = value.status === "complete";
    if (isComplete !== (value.missingParts.length === 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "admin.error.observabilityStatusMismatch",
      });
    }
  });
export type ModelCallSnapshot = z.infer<typeof modelCallSnapshotSchema>;

/** 管理员会话列表项视图(来源、对应用户、最近时间)。 */
export const observabilitySessionViewSchema = z.object({
  id: z.string(),
  source: z.enum(OBSERVABILITY_SOURCES),
  userId: z.string(),
  userName: z.string().nullable(),
  agentId: z.string().nullable(),
  lastCallAt: z.iso.datetime(),
});
export type ObservabilitySessionView = z.infer<
  typeof observabilitySessionViewSchema
>;
export const observabilitySessionViewsSchema = z.array(
  observabilitySessionViewSchema,
);

/** 管理员会话内模型调用记录视图(含完整输入输出与缺失项)。 */
export const modelCallRecordViewSchema = z.object({
  id: z.string(),
  callId: z.string(),
  sequence: z.number().int().nonnegative(),
  model: z.string(),
  status: z.enum(MODEL_CALL_STATUSES),
  missingParts: z.array(z.enum(MODEL_CALL_MISSING_PARTS)),
  startedAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  inputTokens: z.number().int().nonnegative().nullable(),
  outputTokens: z.number().int().nonnegative().nullable(),
  input: modelCallInputSchema.nullable(),
  output: modelCallOutputSchema.nullable(),
});
export type ModelCallRecordView = z.infer<typeof modelCallRecordViewSchema>;

/** 会话内调用记录响应视图:会话摘要 + 按序号升序的调用记录。 */
export const observabilitySessionCallsViewSchema = z.object({
  session: observabilitySessionViewSchema,
  calls: z.array(modelCallRecordViewSchema),
});
export type ObservabilitySessionCallsView = z.infer<
  typeof observabilitySessionCallsViewSchema
>;

/** 用量汇总分组指标:输入/输出/合计合计值、有效条数与未计入条数。 */
const usageSummaryMetricsShape = {
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  countedCalls: z.number().int().nonnegative(),
  uncountedCalls: z.number().int().nonnegative(),
};

/** 按来源汇总分组(固定保留全部来源枚举)。 */
export const observabilityUsageBySourceSchema = z.object({
  source: z.enum(OBSERVABILITY_SOURCES),
  ...usageSummaryMetricsShape,
});
export type ObservabilityUsageBySource = z.infer<
  typeof observabilityUsageBySourceSchema
>;

/** 按模型汇总分组(模型标识沿用观测模型字段上限)。 */
export const observabilityUsageByModelSchema = z.object({
  model: z.string().min(1).max(OBSERVABILITY_MODEL_MAX),
  ...usageSummaryMetricsShape,
});
export type ObservabilityUsageByModel = z.infer<
  typeof observabilityUsageByModelSchema
>;

/** 管理员只读用量汇总视图:按来源与按模型两组独立汇总。 */
export const observabilityUsageSummarySchema = z.object({
  bySource: z.array(observabilityUsageBySourceSchema),
  byModel: z.array(observabilityUsageByModelSchema),
});
export type ObservabilityUsageSummary = z.infer<
  typeof observabilityUsageSummarySchema
>;

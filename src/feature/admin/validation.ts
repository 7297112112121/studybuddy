/**
 * admin 域校验单一真源:agent 表单界限(规则常量)、agent 创建/修改/发布
 * 之外的请求契约与响应 wire 契约及客户端响应复验组合;界限为框架
 * pydantic 约束镜像与已确认业务界限,交叉约束以 refine 表达。
 */
import { z } from "zod";

export const ADMIN_AGENT_NAME_MAX = 50;
export const ADMIN_AGENT_SYSTEM_PROMPT_MAX = 8000;

/** 框架约束镜像(AgentScope ContextConfig/ReActConfig pydantic 界限):
 *  表单界限提示与服务端复验同源引用,勿复写字面值;开闭区间随框架
 *  gt/ge/le 语义,见各行注释。 */
export const CONTEXT_TRIGGER_RATIO_MAX = 0.9; // (0, 0.9]:下界开
export const CONTEXT_RESERVE_RATIO_MAX = 0.9; // (0, 0.9):上下界均开
export const CONTEXT_BUFFER_RATIO_MAX = 1; // [0, 1]:闭区间
export const REACT_GRACE_ITERS_MIN = 1; // 结构化输出宽限迭代 >0

/** 业务界限补齐(框架无约束但非正无意义,已经开发者确认):
 *  推理迭代至少 1 次、工具结果上限非负。 */
export const REACT_MAX_ITERS_MIN = 1;
export const CONTEXT_TOOL_RESULT_LIMIT_MIN = 0;

/** 长模板提交上限(技术默认,建议,待确认):压缩提示词与摘要模板同限。 */
export const ADMIN_AGENT_TEMPLATE_MAX = 20000;

/** 框架配置 chatConfig 请求契约:界限镜像框架 ContextConfig/ReActConfig
 *  pydantic 约束(开闭区间随 gt/ge/le 语义),summarySchema 浅验对象
 *  (键结构交框架校验)。 */
export const adminAgentChatConfigSchema = z
  .object({
    contextConfig: z.object({
      triggerRatio: z
        .number()
        .gt(0, "admin.config.error.triggerRatio")
        .lte(CONTEXT_TRIGGER_RATIO_MAX, "admin.config.error.triggerRatio"),
      reserveRatio: z
        .number()
        .gt(0, "admin.config.error.reserveRatio")
        .lt(CONTEXT_RESERVE_RATIO_MAX, "admin.config.error.reserveRatio"),
      contextBufferRatio: z
        .number()
        .min(0, "admin.config.error.contextBufferRatio")
        .max(CONTEXT_BUFFER_RATIO_MAX, "admin.config.error.contextBufferRatio"),
      compressionPrompt: z
        .string()
        .max(ADMIN_AGENT_TEMPLATE_MAX, "admin.error.promptTooLong"),
      summaryTemplate: z
        .string()
        .max(ADMIN_AGENT_TEMPLATE_MAX, "admin.error.promptTooLong"),
      summarySchema: z.record(z.string(), z.unknown()),
      toolResultLimit: z
        .number()
        .int()
        .min(
          CONTEXT_TOOL_RESULT_LIMIT_MIN,
          "admin.config.error.toolResultLimit",
        ),
      compressionFallbackToTruncation: z.boolean(),
      compressionToolEnabled: z.boolean(),
      maxImageNum: z.number().int().min(0, "admin.config.error.maxImageNum"),
    }),
    reactConfig: z.object({
      maxIters: z
        .number()
        .int()
        .min(REACT_MAX_ITERS_MIN, "admin.config.error.maxIters"),
      structuredOutputGraceIters: z
        .number()
        .int()
        .min(
          REACT_GRACE_ITERS_MIN,
          "admin.config.error.structuredOutputGraceIters",
        ),
      stopOnReject: z.boolean(),
      interruptionMessage: z
        .string()
        .max(ADMIN_AGENT_SYSTEM_PROMPT_MAX, "admin.error.promptTooLong"),
      interruptionRaiseCancelledError: z.boolean(),
    }),
    inviteConfig: z.object({
      invitable: z.boolean(),
      inviteDescription: z.string().nullable(),
    }),
  })
  .superRefine((value, ctx) => {
    if (value.contextConfig.reserveRatio >= value.contextConfig.triggerRatio) {
      ctx.addIssue({
        code: "custom",
        path: ["contextConfig"],
        message: "admin.config.error.reserveRatio",
      });
    }
    if (
      value.inviteConfig.invitable &&
      (value.inviteConfig.inviteDescription ?? "").trim() === ""
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["inviteConfig"],
        message: "admin.config.error.inviteDescription",
      });
    }
  });

export type AdminAgentChatConfigInput = z.infer<
  typeof adminAgentChatConfigSchema
>;

export const adminAgentUpdateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.nameRequired")
    .max(ADMIN_AGENT_NAME_MAX, "admin.error.nameTooLong")
    .optional(),
  systemPrompt: z
    .string()
    .min(1, "admin.error.promptRequired")
    .max(ADMIN_AGENT_SYSTEM_PROMPT_MAX, "admin.error.promptTooLong")
    .optional(),
  chatConfig: adminAgentChatConfigSchema.optional(),
  // 业务裁决:保存即整表单全量提交,模型绑定同样必填
  modelConfigId: z.string().min(1, "admin.error.modelConfigRequired"),
  // AXY-57:长期记忆开关(Next 侧业务数据,不随框架载荷下发)
  memoryEnabled: z.boolean().optional(),
});

export type AdminAgentUpdateInput = z.infer<typeof adminAgentUpdateSchema>;

/** agent 创建请求契约(AXY-31,一步填全):名称必填;系统提示词/对话配置
 *  可选,留空走框架出厂默认;模型绑定可选(与更新臂的必填裁决不同——
 *  新建允许未绑定进入未发布态,发布前置经发布闸门校验模型绑定,BR-4)。 */
export const adminAgentCreateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.nameRequired")
    .max(ADMIN_AGENT_NAME_MAX, "admin.error.nameTooLong"),
  systemPrompt: z
    .string()
    .min(1, "admin.error.promptRequired")
    .max(ADMIN_AGENT_SYSTEM_PROMPT_MAX, "admin.error.promptTooLong")
    .optional(),
  chatConfig: adminAgentChatConfigSchema.optional(),
  modelConfigId: z
    .string()
    .min(1, "admin.error.modelConfigRequired")
    .optional(),
});

export type AdminAgentCreateInput = z.infer<typeof adminAgentCreateSchema>;

/** agent 管理视图(含框架配置 chatConfig 三组):只描述 wire 现状,不复用
 *  请求侧界限;客户端响应复验引用同一 schema。chatConfig 必填(python
 *  半边 adminListAgents 已透出)。 */
export const agentContextConfigSchema = z.object({
  triggerRatio: z.number(),
  reserveRatio: z.number(),
  contextBufferRatio: z.number(),
  compressionPrompt: z.string(),
  summaryTemplate: z.string(),
  summarySchema: z.record(z.string(), z.unknown()),
  toolResultLimit: z.number().int(),
  compressionFallbackToTruncation: z.boolean(),
  compressionToolEnabled: z.boolean(),
  maxImageNum: z.number().int().min(0),
});

export type AgentContextConfigView = z.infer<typeof agentContextConfigSchema>;

export const agentReactConfigSchema = z.object({
  maxIters: z.number().int(),
  structuredOutputGraceIters: z.number().int(),
  stopOnReject: z.boolean(),
  interruptionMessage: z.string(),
  interruptionRaiseCancelledError: z.boolean(),
});

export type AgentReactConfigView = z.infer<typeof agentReactConfigSchema>;

export const agentInviteConfigSchema = z.object({
  invitable: z.boolean(),
  inviteDescription: z.string().nullable(),
});

export type AgentInviteConfigView = z.infer<typeof agentInviteConfigSchema>;

export const agentChatConfigSchema = z.object({
  contextConfig: agentContextConfigSchema,
  reactConfig: agentReactConfigSchema,
  inviteConfig: agentInviteConfigSchema,
});

export type AgentChatConfigView = z.infer<typeof agentChatConfigSchema>;

export const adminAgentViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  systemPrompt: z.string(),
  createdAt: z.string(),
  editable: z.boolean(),
  chatConfig: agentChatConfigSchema,
  // 模型绑定在 Next 侧(框架 agent 记录无此概念),经绑定表合并;
  // python 直出的记录无该字段,实现期合并后转必填
  modelConfigId: z.string().optional(),
  // 发布状态在 Next 侧(框架 agent 记录无此概念),经发布状态表合并;
  // 缺行视为未发布(AXY-31 语义反转,默认不可见);python 直出的记录
  // 无该字段,合并后下发
  published: z.boolean().optional(),
  // 预定义实例标记在 Next 侧(AXY-50),经来源登记表合并;python 直出
  // 的记录无该字段,合并后下发
  isPreset: z.boolean().optional(),
  // 长期记忆开关在 Next 侧(AXY-57),经发布状态表合并;缺行/预定义实例按 false
  memoryEnabled: z.boolean().optional(),
  // 系统定义更新标识(AXY-66):预定义实例当前配置与定义显式提供字段不一致为
  // true;非预定义、一致或定义条目缺失均为 false(由服务端清单读合并下发)
  presetUpdateAvailable: z.boolean().optional(),
});

export type AdminAgentView = z.infer<typeof adminAgentViewSchema>;

/** 读端点响应复验组合:agent 清单与 agent 创建回执。 */
export const adminAgentViewsSchema = z.array(adminAgentViewSchema);
export const adminAgentCreatedViewSchema = z.object({ id: z.string() });

/** agent 工具配置写入入参:整组替换(对齐 chatConfig 提交即整组替换口径)。 */
export const adminAgentToolsUpdateSchema = z.object({
  toolIds: z.array(z.string().min(1)),
});
export type AdminAgentToolsUpdateInput = z.infer<
  typeof adminAgentToolsUpdateSchema
>;

/** agent 当前工具集读出参(agent 工具区段复选初始态数据源)。 */
export const adminAgentToolsViewSchema = z.object({
  toolIds: z.array(z.string()),
});
export type AdminAgentToolsView = z.infer<typeof adminAgentToolsViewSchema>;

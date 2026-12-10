/**
 * admin 域校验单一真源:agent 表单界限与角色值域(规则常量)、agent 与
 * 模型配置的请求/响应 wire 契约,及客户端响应复验组合;界限为框架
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

/** 模型配置界限(技术默认,建议,待确认):显示名与模型名长度上限;
 *  baseUrl 覆盖官方凭据字段可选值。providerType 值域为框架凭据类型
 *  官方注册表(GET /credential/schemas),服务层动态校验,wire 层仅
 *  非空约束。 */
export const MODEL_CONFIG_NAME_MAX = 100;
export const MODEL_CONFIG_MODEL_MAX = 200;
export const MODEL_CONFIG_BASE_URL_MAX = 2000;

/** 角色值域:admin 插件配置与守卫判定同源。 */
export const USER_ROLE = "user";
export const ADMIN_ROLE = "admin";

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

export const adminAgentCreateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.nameRequired")
    .max(ADMIN_AGENT_NAME_MAX, "admin.error.nameTooLong"),
  systemPrompt: z
    .string()
    .min(1, "admin.error.promptRequired")
    .max(ADMIN_AGENT_SYSTEM_PROMPT_MAX, "admin.error.promptTooLong"),
  chatConfig: adminAgentChatConfigSchema,
  // 业务裁决:agent 配置必须绑定模型,不配置无法保存
  modelConfigId: z.string().min(1, "admin.error.modelConfigRequired"),
});

export type AdminAgentCreateInput = z.infer<typeof adminAgentCreateSchema>;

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
});

export type AdminAgentUpdateInput = z.infer<typeof adminAgentUpdateSchema>;

/** 发布/取消发布入参:布尔开关即唯一转换通道,重复提交幂等无效果。 */
export const adminAgentPublishSchema = z.object({
  published: z.boolean(),
});

export type AdminAgentPublishInput = z.infer<typeof adminAgentPublishSchema>;

/** 开头提示词字数上限(建议值,待确认;与职位提示词同量级)。 */
export const OPENING_PROMPT_MAX = 2000;

/** 引导配置设置入参:主动发问开关与开头提示词;开关启用时开头提示词
    必填(启用而未配置即拒绝,防止启用后无话可装配)。 */
export const adminAgentGuidanceSchema = z
  .object({
    proactiveOnboarding: z.boolean(),
    openingPrompt: z
      .string()
      .trim()
      .min(1, "admin.error.openingPromptRequired")
      .max(OPENING_PROMPT_MAX, "admin.error.openingPromptTooLong")
      .optional(),
  })
  .refine(
    (value) => !value.proactiveOnboarding || value.openingPrompt !== undefined,
    { message: "admin.error.openingPromptRequired" },
  );

export type AdminAgentGuidanceInput = z.infer<typeof adminAgentGuidanceSchema>;

/** 引导配置读出参(agent 设置区段回显数据源;未配置由端点归一为
    {proactiveOnboarding:false, openingPrompt:null})。 */
export const adminAgentGuidanceViewSchema = z.object({
  proactiveOnboarding: z.boolean(),
  openingPrompt: z.string().nullable(),
});
export type AdminAgentGuidanceView = z.infer<
  typeof adminAgentGuidanceViewSchema
>;

/** 模型配置创建:apiKey 必填;providerType 值域为框架凭据类型官方注册
 *  表,服务层动态校验,wire 层仅非空约束。 */
export const modelConfigCreateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.modelNameRequired")
    .max(MODEL_CONFIG_NAME_MAX, "admin.error.modelNameTooLong"),
  providerType: z.string().min(1, "admin.error.providerTypeRequired"),
  model: z
    .string()
    .min(1, "admin.error.modelRequired")
    .max(MODEL_CONFIG_MODEL_MAX, "admin.error.modelTooLong"),
  apiKey: z.string().min(1, "admin.error.apiKeyRequired"),
  baseUrl: z
    .string()
    .max(MODEL_CONFIG_BASE_URL_MAX, "admin.error.baseUrlTooLong")
    .optional(),
});

export type ModelConfigCreateInput = z.infer<typeof modelConfigCreateSchema>;

/** 模型配置更新:全部可选;apiKey 缺省或空串 = 保留旧值(业务裁决),
 *  服务层组装框架凭据全量 payload 时补旧密钥。 */
export const modelConfigUpdateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.modelNameRequired")
    .max(MODEL_CONFIG_NAME_MAX, "admin.error.modelNameTooLong")
    .optional(),
  providerType: z
    .string()
    .min(1, "admin.error.providerTypeRequired")
    .optional(),
  model: z
    .string()
    .min(1, "admin.error.modelRequired")
    .max(MODEL_CONFIG_MODEL_MAX, "admin.error.modelTooLong")
    .optional(),
  apiKey: z.string().optional(),
  baseUrl: z
    .string()
    .max(MODEL_CONFIG_BASE_URL_MAX, "admin.error.baseUrlTooLong")
    .optional(),
});

export type ModelConfigUpdateInput = z.infer<typeof modelConfigUpdateSchema>;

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
  // 缺行视为已发布(存量兜底);python 直出的记录无该字段,合并后下发
  published: z.boolean().optional(),
});

export type AdminAgentView = z.infer<typeof adminAgentViewSchema>;

/** 模型配置管理视图:密钥永不透出(api_key 只存框架凭据存储);
 *  credentialId 为框架凭据资源 id(非密),会话创建装配消费。 */
export const modelConfigViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  providerType: z.string(),
  model: z.string(),
  credentialId: z.string(),
  baseUrl: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ModelConfigView = z.infer<typeof modelConfigViewSchema>;

/** 读端点响应复验组合:agent 清单、模型配置清单、agent 创建回执、
 *  官方凭据类型注册表项(类型判别值与展示名,表单下拉源)。 */
export const adminAgentViewsSchema = z.array(adminAgentViewSchema);
export const adminAgentCreatedViewSchema = z.object({ id: z.string() });
export const modelConfigViewsSchema = z.array(modelConfigViewSchema);
export const credentialTypeItemsSchema = z.array(
  z.object({ type: z.string(), title: z.string() }),
);

// ── 工具域(工具管理与 agent 工具配置) ──

export const TOOL_NAME_MAX = 100;
export const TOOL_DESCRIPTION_MAX = 2000;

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
});
export type AdminToolUpdateInput = z.infer<typeof adminToolUpdateSchema>;

/** 职位界限:名称与基础提示词的字数上限,UI maxLength 与服务端复验同源。 */
export const POSITION_NAME_MAX = 20;
export const POSITION_PROMPT_MAX = 2000;

/** 职位新增入参:名称与基础提示词均必填,空白拒绝。 */
export const positionCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "admin.error.positionNameRequired")
    .max(POSITION_NAME_MAX, "admin.error.positionNameTooLong"),
  basePrompt: z
    .string()
    .trim()
    .min(1, "admin.error.positionPromptRequired")
    .max(POSITION_PROMPT_MAX, "admin.error.positionPromptTooLong"),
});

export type AdminPositionCreateInput = z.infer<typeof positionCreateSchema>;

/** 职位编辑入参:全部可选(PATCH 语义,仅提交字段参与合并)。 */
export const positionUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "admin.error.positionNameRequired")
    .max(POSITION_NAME_MAX, "admin.error.positionNameTooLong")
    .optional(),
  basePrompt: z
    .string()
    .trim()
    .min(1, "admin.error.positionPromptRequired")
    .max(POSITION_PROMPT_MAX, "admin.error.positionPromptTooLong")
    .optional(),
});

export type AdminPositionUpdateInput = z.infer<typeof positionUpdateSchema>;

/** 职位模型绑定设置入参:绑定模型配置,null 即解除绑定。 */
export const positionModelConfigSetSchema = z.object({
  modelConfigId: z
    .string()
    .uuid("admin.error.positionModelConfigRequired")
    .nullable(),
});

export type AdminPositionModelConfigSetInput = z.infer<
  typeof positionModelConfigSetSchema
>;

/** 职位管理视图(wire 出参):日期折 ISO 字符串。 */
export const positionViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  basePrompt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type PositionView = z.infer<typeof positionViewSchema>;
export const positionViewsSchema = z.array(positionViewSchema);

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

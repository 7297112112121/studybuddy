/**
 * admin 域校验界限单测(归属单测轨):chatConfig 框架界限镜像与
 * superRefine 交叉约束、agent/模型配置请求界限与文案键、角色值域
 * 常量;wire 出参复验锚归 tests/unit/app/api 承接。
 */
import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  ADMIN_AGENT_NAME_MAX,
  ADMIN_AGENT_SYSTEM_PROMPT_MAX,
  ADMIN_AGENT_TEMPLATE_MAX,
  ADMIN_ROLE,
  CONTEXT_BUFFER_RATIO_MAX,
  CONTEXT_RESERVE_RATIO_MAX,
  CONTEXT_TOOL_RESULT_LIMIT_MIN,
  CONTEXT_TRIGGER_RATIO_MAX,
  MODEL_CONFIG_BASE_URL_MAX,
  MODEL_CONFIG_MODEL_MAX,
  MODEL_CONFIG_NAME_MAX,
  REACT_GRACE_ITERS_MIN,
  REACT_MAX_ITERS_MIN,
  USER_ROLE,
  adminAgentChatConfigSchema,
  adminAgentCreateSchema,
  adminAgentUpdateSchema,
  credentialTypeItemsSchema,
  modelConfigCreateSchema,
  modelConfigUpdateSchema,
  type AdminAgentChatConfigInput,
} from "@/validation/admin";

type ChatIssue = { path: PropertyKey[]; message: string };

/** 取 safeParse 失败 issues 的快捷断言(zod message 即 i18n key)。 */
function issuesOf(schema: z.ZodType, input: unknown) {
  const result = schema.safeParse(input);
  expect(result.success).toBe(false);
  return result.error!.issues;
}

/** 按「路径点串 + 文案键」精确匹配 issue 存在性。 */
function hasIssue(issues: ChatIssue[], path: string, message: string): boolean {
  return issues.some((i) => i.path.join(".") === path && i.message === message);
}

const VALID_CHAT_CONFIG: AdminAgentChatConfigInput = {
  contextConfig: {
    triggerRatio: 0.8,
    reserveRatio: 0.1,
    contextBufferRatio: 0.2,
    compressionPrompt: "压缩模板",
    summaryTemplate: "摘要模板",
    summarySchema: {},
    toolResultLimit: 50000,
    compressionFallbackToTruncation: false,
    compressionToolEnabled: false,
    maxImageNum: 0,
  },
  reactConfig: {
    maxIters: 5,
    structuredOutputGraceIters: 1,
    stopOnReject: false,
    interruptionMessage: "中断提示",
    interruptionRaiseCancelledError: false,
  },
  inviteConfig: { invitable: false, inviteDescription: null },
};

function withContext(
  patch: Partial<AdminAgentChatConfigInput["contextConfig"]>,
): AdminAgentChatConfigInput {
  return {
    ...VALID_CHAT_CONFIG,
    contextConfig: { ...VALID_CHAT_CONFIG.contextConfig, ...patch },
  };
}

function withReact(
  patch: Partial<AdminAgentChatConfigInput["reactConfig"]>,
): AdminAgentChatConfigInput {
  return {
    ...VALID_CHAT_CONFIG,
    reactConfig: { ...VALID_CHAT_CONFIG.reactConfig, ...patch },
  };
}

function withInvite(
  patch: Partial<AdminAgentChatConfigInput["inviteConfig"]>,
): AdminAgentChatConfigInput {
  return {
    ...VALID_CHAT_CONFIG,
    inviteConfig: { ...VALID_CHAT_CONFIG.inviteConfig, ...patch },
  };
}

describe("角色值域常量", () => {
  it("角色判别值字面值锁定(改动即有意变更,须同步本测试)", () => {
    expect(USER_ROLE).toBe("user");
    expect(ADMIN_ROLE).toBe("admin");
  });
});

describe("adminAgentChatConfigSchema 界限(框架 ContextConfig/ReActConfig 镜像)", () => {
  it("接受界限内全量合法配置", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(VALID_CHAT_CONFIG).success,
    ).toBe(true);
  });

  it("接受 triggerRatio 恰为上限 0.9(下界 0 开区间随 gt 语义)", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withContext({ triggerRatio: CONTEXT_TRIGGER_RATIO_MAX }),
      ).success,
    ).toBe(true);
  });

  it.each([
    { value: 0, message: "admin.config.error.triggerRatio" },
    {
      value: CONTEXT_TRIGGER_RATIO_MAX + 0.01,
      message: "admin.config.error.triggerRatio",
    },
  ])("拒绝越界 triggerRatio($value)并产出文案键", ({ value, message }) => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withContext({ triggerRatio: value }),
    );
    expect(hasIssue(issues, "contextConfig.triggerRatio", message)).toBe(true);
  });

  it("接受 reserveRatio 恰在开区间内 0.89(交叉约束须小于 triggerRatio)", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withContext({
          triggerRatio: CONTEXT_TRIGGER_RATIO_MAX,
          reserveRatio: CONTEXT_RESERVE_RATIO_MAX - 0.01,
        }),
      ).success,
    ).toBe(true);
  });

  it.each([
    { value: 0, message: "admin.config.error.reserveRatio" },
    {
      value: CONTEXT_RESERVE_RATIO_MAX,
      message: "admin.config.error.reserveRatio",
    },
  ])(
    "拒绝越界 reserveRatio($value)并产出文案键(上界开区间随 lt 语义)",
    ({ value, message }) => {
      const issues = issuesOf(
        adminAgentChatConfigSchema,
        withContext({ reserveRatio: value }),
      );
      expect(hasIssue(issues, "contextConfig.reserveRatio", message)).toBe(
        true,
      );
    },
  );

  it("接受闭区间下界 contextBufferRatio 0", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withContext({ contextBufferRatio: 0 }),
      ).success,
    ).toBe(true);
  });

  it("接受闭区间上界 contextBufferRatio 1", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withContext({ contextBufferRatio: CONTEXT_BUFFER_RATIO_MAX }),
      ).success,
    ).toBe(true);
  });

  it("拒绝超上界一位的 contextBufferRatio 并产出文案键", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withContext({ contextBufferRatio: CONTEXT_BUFFER_RATIO_MAX + 0.1 }),
    );
    expect(
      hasIssue(
        issues,
        "contextConfig.contextBufferRatio",
        "admin.config.error.contextBufferRatio",
      ),
    ).toBe(true);
  });

  it("拒绝负 contextBufferRatio 并产出文案键", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withContext({ contextBufferRatio: -0.1 }),
    );
    expect(
      hasIssue(
        issues,
        "contextConfig.contextBufferRatio",
        "admin.config.error.contextBufferRatio",
      ),
    ).toBe(true);
  });

  it.each([
    { field: "compressionPrompt" as const },
    { field: "summaryTemplate" as const },
  ])("拒绝超上限一位的 $field 并产出越界文案键", ({ field }) => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withContext({ [field]: "x".repeat(ADMIN_AGENT_TEMPLATE_MAX + 1) }),
    );
    expect(
      hasIssue(issues, `contextConfig.${field}`, "admin.error.promptTooLong"),
    ).toBe(true);
  });

  it.each([
    { field: "compressionPrompt" as const },
    { field: "summaryTemplate" as const },
  ])("接受恰为上限长度的 $field", ({ field }) => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withContext({ [field]: "x".repeat(ADMIN_AGENT_TEMPLATE_MAX) }),
      ).success,
    ).toBe(true);
  });

  it("拒绝负 toolResultLimit 并产出文案键(下界为业务补齐非负)", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withContext({ toolResultLimit: CONTEXT_TOOL_RESULT_LIMIT_MIN - 1 }),
    );
    expect(
      hasIssue(
        issues,
        "contextConfig.toolResultLimit",
        "admin.config.error.toolResultLimit",
      ),
    ).toBe(true);
  });

  it("接受 toolResultLimit 恰为下界 0", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withContext({ toolResultLimit: CONTEXT_TOOL_RESULT_LIMIT_MIN }),
      ).success,
    ).toBe(true);
  });

  it("拒绝负 maxImageNum 并产出文案键", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withContext({ maxImageNum: -1 }),
    );
    expect(
      hasIssue(
        issues,
        "contextConfig.maxImageNum",
        "admin.config.error.maxImageNum",
      ),
    ).toBe(true);
  });

  it("接受 maxImageNum 恰为下界 0", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(withContext({ maxImageNum: 0 }))
        .success,
    ).toBe(true);
  });

  it("拒绝低于下界的 maxIters 并产出文案键(推理迭代至少 1 次)", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withReact({ maxIters: REACT_MAX_ITERS_MIN - 1 }),
    );
    expect(
      hasIssue(issues, "reactConfig.maxIters", "admin.config.error.maxIters"),
    ).toBe(true);
  });

  it("接受 maxIters 恰为下界 1", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withReact({ maxIters: REACT_MAX_ITERS_MIN }),
      ).success,
    ).toBe(true);
  });

  it("拒绝低于下界的 structuredOutputGraceIters 并产出文案键(宽限迭代 >0)", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withReact({ structuredOutputGraceIters: REACT_GRACE_ITERS_MIN - 1 }),
    );
    expect(
      hasIssue(
        issues,
        "reactConfig.structuredOutputGraceIters",
        "admin.config.error.structuredOutputGraceIters",
      ),
    ).toBe(true);
  });

  it("接受 structuredOutputGraceIters 恰为下界 1", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withReact({ structuredOutputGraceIters: REACT_GRACE_ITERS_MIN }),
      ).success,
    ).toBe(true);
  });

  it("拒绝超上限一位的 interruptionMessage 并产出越界文案键", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withReact({
        interruptionMessage: "x".repeat(ADMIN_AGENT_SYSTEM_PROMPT_MAX + 1),
      }),
    );
    expect(
      hasIssue(
        issues,
        "reactConfig.interruptionMessage",
        "admin.error.promptTooLong",
      ),
    ).toBe(true);
  });

  it("接受恰为上限长度的 interruptionMessage", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withReact({
          interruptionMessage: "x".repeat(ADMIN_AGENT_SYSTEM_PROMPT_MAX),
        }),
      ).success,
    ).toBe(true);
  });
});

describe("adminAgentChatConfigSchema superRefine 交叉约束", () => {
  it("reserveRatio 等于 triggerRatio 时产出 contextConfig 路径的 reserveRatio 文案键", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withContext({ triggerRatio: 0.5, reserveRatio: 0.5 }),
    );
    expect(
      hasIssue(issues, "contextConfig", "admin.config.error.reserveRatio"),
    ).toBe(true);
  });

  it("reserveRatio 大于 triggerRatio 时同样产出 reserveRatio 文案键", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withContext({ triggerRatio: 0.5, reserveRatio: 0.6 }),
    );
    expect(
      hasIssue(issues, "contextConfig", "admin.config.error.reserveRatio"),
    ).toBe(true);
  });

  it("reserveRatio 小于 triggerRatio 时通过交叉约束", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withContext({ triggerRatio: 0.5, reserveRatio: 0.4 }),
      ).success,
    ).toBe(true);
  });

  it("可邀请且描述为 null 时产出 inviteConfig 路径的 inviteDescription 文案键", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withInvite({ invitable: true, inviteDescription: null }),
    );
    expect(
      hasIssue(issues, "inviteConfig", "admin.config.error.inviteDescription"),
    ).toBe(true);
    const cross = issues.find(
      (i) => i.message === "admin.config.error.inviteDescription",
    );
    expect(cross!.code).toBe("custom");
  });

  it("可邀请且描述为纯空白时同样产出 inviteDescription 文案键", () => {
    const issues = issuesOf(
      adminAgentChatConfigSchema,
      withInvite({ invitable: true, inviteDescription: "   " }),
    );
    expect(
      hasIssue(issues, "inviteConfig", "admin.config.error.inviteDescription"),
    ).toBe(true);
  });

  it("可邀请且描述非空白时通过交叉约束", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(
        withInvite({ invitable: true, inviteDescription: "邀请说明" }),
      ).success,
    ).toBe(true);
  });

  it("不可邀请且描述为 null 时通过交叉约束", () => {
    expect(
      adminAgentChatConfigSchema.safeParse(VALID_CHAT_CONFIG).success,
    ).toBe(true);
  });
});

describe("adminAgentCreateSchema 模型绑定必填", () => {
  const VALID_AGENT = {
    name: "学习伙伴",
    systemPrompt: "系统提示",
    chatConfig: VALID_CHAT_CONFIG,
    modelConfigId: "mc-1",
  };

  it("接受绑定模型 id 的合法入参", () => {
    expect(adminAgentCreateSchema.safeParse(VALID_AGENT).success).toBe(true);
  });

  it("拒绝空 modelConfigId 并产出必填文案键", () => {
    const issues = issuesOf(adminAgentCreateSchema, {
      ...VALID_AGENT,
      modelConfigId: "",
    });
    expect(
      hasIssue(issues, "modelConfigId", "admin.error.modelConfigRequired"),
    ).toBe(true);
  });
});

describe("adminAgentUpdateSchema 界限(保存即整表单全量提交)", () => {
  const VALID_AGENT = {
    name: "学习伙伴",
    systemPrompt: "系统提示",
    chatConfig: VALID_CHAT_CONFIG,
    modelConfigId: "mc-1",
  };

  it("接受恰为上限长度的 name", () => {
    expect(
      adminAgentUpdateSchema.safeParse({
        ...VALID_AGENT,
        name: "a".repeat(ADMIN_AGENT_NAME_MAX),
      }).success,
    ).toBe(true);
  });

  it("拒绝空 name 并产出必填文案键", () => {
    const issues = issuesOf(adminAgentUpdateSchema, {
      ...VALID_AGENT,
      name: "",
    });
    expect(hasIssue(issues, "name", "admin.error.nameRequired")).toBe(true);
  });

  it("拒绝超上限一位的 name 并产出越界文案键", () => {
    const issues = issuesOf(adminAgentUpdateSchema, {
      ...VALID_AGENT,
      name: "a".repeat(ADMIN_AGENT_NAME_MAX + 1),
    });
    expect(hasIssue(issues, "name", "admin.error.nameTooLong")).toBe(true);
  });

  it("拒绝空 systemPrompt 并产出必填文案键", () => {
    const issues = issuesOf(adminAgentUpdateSchema, {
      ...VALID_AGENT,
      systemPrompt: "",
    });
    expect(hasIssue(issues, "systemPrompt", "admin.error.promptRequired")).toBe(
      true,
    );
  });

  it("拒绝空 modelConfigId 并产出必填文案键", () => {
    const issues = issuesOf(adminAgentUpdateSchema, {
      ...VALID_AGENT,
      modelConfigId: "",
    });
    expect(
      hasIssue(issues, "modelConfigId", "admin.error.modelConfigRequired"),
    ).toBe(true);
  });
});

describe("credentialTypeItemsSchema(凭据类型注册表读锚)", () => {
  it("接受 type 与 title 注册表项并原样产出", () => {
    expect(
      credentialTypeItemsSchema.parse([{ type: "openai", title: "OpenAI" }]),
    ).toEqual([{ type: "openai", title: "OpenAI" }]);
  });

  it("拒绝缺 title 的注册表项(项形状两字段完整)", () => {
    expect(
      credentialTypeItemsSchema.safeParse([{ type: "openai" }]).success,
    ).toBe(false);
  });
});

describe("modelConfigCreateSchema(模型配置创建)", () => {
  const VALID_CONFIG = {
    name: "配置一",
    providerType: "openai",
    model: "gpt-x",
    apiKey: "sk-x",
    baseUrl: "https://api.example.com",
  };

  it("接受全量合法入参", () => {
    expect(modelConfigCreateSchema.safeParse(VALID_CONFIG).success).toBe(true);
  });

  it("接受缺可选 baseUrl", () => {
    expect(
      modelConfigCreateSchema.safeParse({
        name: "配置一",
        providerType: "openai",
        model: "gpt-x",
        apiKey: "sk-x",
      }).success,
    ).toBe(true);
  });

  it("拒绝空 name 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      name: "",
    });
    expect(hasIssue(issues, "name", "admin.error.modelNameRequired")).toBe(
      true,
    );
  });

  it("接受恰为上限长度的 name", () => {
    expect(
      modelConfigCreateSchema.safeParse({
        ...VALID_CONFIG,
        name: "a".repeat(MODEL_CONFIG_NAME_MAX),
      }).success,
    ).toBe(true);
  });

  it("拒绝超上限一位的 name 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      name: "a".repeat(MODEL_CONFIG_NAME_MAX + 1),
    });
    expect(hasIssue(issues, "name", "admin.error.modelNameTooLong")).toBe(true);
  });

  it("拒绝空 providerType 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      providerType: "",
    });
    expect(
      hasIssue(issues, "providerType", "admin.error.providerTypeRequired"),
    ).toBe(true);
  });

  it("拒绝空 model 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      model: "",
    });
    expect(hasIssue(issues, "model", "admin.error.modelRequired")).toBe(true);
  });

  it("接受恰为上限长度的 model", () => {
    expect(
      modelConfigCreateSchema.safeParse({
        ...VALID_CONFIG,
        model: "a".repeat(MODEL_CONFIG_MODEL_MAX),
      }).success,
    ).toBe(true);
  });

  it("拒绝超上限一位的 model 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      model: "a".repeat(MODEL_CONFIG_MODEL_MAX + 1),
    });
    expect(hasIssue(issues, "model", "admin.error.modelTooLong")).toBe(true);
  });

  it("拒绝空 apiKey 并产出必填文案键(创建必填)", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      apiKey: "",
    });
    expect(hasIssue(issues, "apiKey", "admin.error.apiKeyRequired")).toBe(true);
  });

  it("接受恰为上限长度的 baseUrl", () => {
    expect(
      modelConfigCreateSchema.safeParse({
        ...VALID_CONFIG,
        baseUrl: "h".repeat(MODEL_CONFIG_BASE_URL_MAX),
      }).success,
    ).toBe(true);
  });

  it("拒绝超上限一位的 baseUrl 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      baseUrl: "h".repeat(MODEL_CONFIG_BASE_URL_MAX + 1),
    });
    expect(hasIssue(issues, "baseUrl", "admin.error.baseUrlTooLong")).toBe(
      true,
    );
  });
});

describe("modelConfigUpdateSchema(模型配置更新,全部可选)", () => {
  it("接受空对象(全字段可选)", () => {
    expect(modelConfigUpdateSchema.safeParse({}).success).toBe(true);
  });

  it("接受空 apiKey(空串=保留旧值,业务裁决)", () => {
    expect(modelConfigUpdateSchema.safeParse({ apiKey: "" }).success).toBe(
      true,
    );
  });

  it("接受全字段部分更新并原样产出", () => {
    expect(
      modelConfigUpdateSchema.parse({
        name: "配置一",
        providerType: "openai",
        model: "gpt-x",
        apiKey: "",
        baseUrl: "https://api.example.com",
      }),
    ).toEqual({
      name: "配置一",
      providerType: "openai",
      model: "gpt-x",
      apiKey: "",
      baseUrl: "https://api.example.com",
    });
  });

  it("拒绝空 name 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, { name: "" });
    expect(hasIssue(issues, "name", "admin.error.modelNameRequired")).toBe(
      true,
    );
  });

  it("拒绝超上限一位的 name 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, {
      name: "a".repeat(MODEL_CONFIG_NAME_MAX + 1),
    });
    expect(hasIssue(issues, "name", "admin.error.modelNameTooLong")).toBe(true);
  });

  it("拒绝空 providerType 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, { providerType: "" });
    expect(
      hasIssue(issues, "providerType", "admin.error.providerTypeRequired"),
    ).toBe(true);
  });

  it("拒绝空 model 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, { model: "" });
    expect(hasIssue(issues, "model", "admin.error.modelRequired")).toBe(true);
  });

  it("拒绝超上限一位的 model 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, {
      model: "a".repeat(MODEL_CONFIG_MODEL_MAX + 1),
    });
    expect(hasIssue(issues, "model", "admin.error.modelTooLong")).toBe(true);
  });

  it("拒绝超上限一位的 baseUrl 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, {
      baseUrl: "h".repeat(MODEL_CONFIG_BASE_URL_MAX + 1),
    });
    expect(hasIssue(issues, "baseUrl", "admin.error.baseUrlTooLong")).toBe(
      true,
    );
  });
});

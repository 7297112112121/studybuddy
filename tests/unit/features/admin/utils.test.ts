/**
 * admin 特性纯函数单测:模型配置草稿提交门、框架默认值镜像、草稿逐字段
 * 对比与编辑草稿提交门校验;界限引用 validation/admin 单一来源。
 */
import { describe, expect, it } from "vitest";

import type {
  AdminAgentView,
  AgentChatConfigView,
} from "@/app/api/admin/response";
import {
  AGENT_CHAT_CONFIG_DEFAULTS,
  diffFieldKeys,
  invalidAgentDraftKeys,
  invalidModelConfigDraftKeys,
  type ModelConfigDraft,
} from "@/features/admin/utils";

const VALID_DRAFT: ModelConfigDraft = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  apiKey: "sk-xxx",
  baseUrl: "",
};

const AGENT: AdminAgentView = {
  id: "agt-1",
  name: "示例 agent 甲",
  systemPrompt: "提示词原文",
  createdAt: "2026-12-01T10:00:00",
  editable: true,
  chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
  modelConfigId: "cfg-1",
};

describe("invalidModelConfigDraftKeys 模型配置草稿提交门", () => {
  it("全齐稿isNew:无拦截键", () => {
    expect(invalidModelConfigDraftKeys(VALID_DRAFT, true)).toEqual([]);
  });

  it("编辑态 apiKey 留空 = 保留旧值,不拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, apiKey: "" }, false),
    ).toEqual([]);
  });

  it("新建态 apiKey 留空拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, apiKey: "" }, true),
    ).toEqual(["apiKey"]);
  });

  it("apiKey 纯空白等同留空", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, apiKey: "   " }, true),
    ).toEqual(["apiKey"]);
  });

  it("name 纯空白拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, name: "  " }, true),
    ).toEqual(["name"]);
  });

  it("providerType 缺失拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, providerType: "" }, true),
    ).toEqual(["providerType"]);
  });

  it("model 纯空白拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, model: " " }, true),
    ).toEqual(["model"]);
  });

  it("全空稿按声明顺序逐项拦截", () => {
    const blank: ModelConfigDraft = {
      id: "cfg-1",
      name: "",
      providerType: "",
      model: "",
      apiKey: "",
      baseUrl: "",
    };
    expect(invalidModelConfigDraftKeys(blank, true)).toEqual([
      "name",
      "providerType",
      "model",
      "apiKey",
    ]);
    expect(invalidModelConfigDraftKeys(blank, false)).toEqual([
      "name",
      "providerType",
      "model",
    ]);
  });
});

describe("AGENT_CHAT_CONFIG_DEFAULTS 框架默认值镜像", () => {
  it("默认值逐项等于框架出厂值", () => {
    const expected: AgentChatConfigView = {
      contextConfig: {
        triggerRatio: 0.8,
        reserveRatio: 0.1,
        contextBufferRatio: 0.2,
        compressionPrompt:
          "<system-hint>You have been working on the task described above. Now write a continuation summary that will allow you to resume work efficiently in a future context window where the conversation history will be replaced with this summary. Your summary should be structured, concise, and actionable.\nThe current time is {current_time}.\nThis summary may itself be summarized again later, and the conversation history it refers to will be gone, so every reference must be self-contained — resolve anything that depends on the vanished context into an absolute, fully-qualified form:\n- Time: convert relative expressions ('today', 'now', 'yesterday', 'tomorrow', 'recently') to absolute dates using the current time above; re-anchor them even if an earlier summary already wrote them relatively.\n- Names & pointers: use file paths, symbol names, PR/issue numbers, IDs, URLs, and exact commands/error strings verbatim instead of 'this file', 'the above', 'the second approach', 'the 5 failing tests'.\n- In-flight work: record everything still pending, especially tools launched in the background whose results you are still waiting on — give each one's id and a short note of what it is doing — and mark each item's owner (user request vs your own decision) and status (done / pending / blocked).\n</system-hint>",
        summaryTemplate:
          "<system-info>Here is a summary of your previous work\n# Task Overview\n{task_overview}\n\n# Current State\n{current_state}\n\n# Important Discoveries\n{important_discoveries}\n\n# Next Steps\n{next_steps}\n\n# Context to Preserve\n{context_to_preserve}</system-info>",
        summarySchema: {
          description:
            "The compressed memory model, used to generate summary of old memories",
          properties: {
            task_overview: {
              description:
                "The user's core request and success criteria.\nAny clarifications or constraints they specified",
              title: "Task Overview",
              type: "string",
            },
            current_state: {
              description:
                "What has been completed so far.\nFile created, modified, or analyzed (with paths if relevant).\nKey outputs or artifacts produced.",
              title: "Current State",
              type: "string",
            },
            important_discoveries: {
              description:
                "Technical constraints or requirements uncovered.\nDecisions made and their rationale.\nErrors encountered, and how they were resolved.\nWhat alternatives were tried and why they didn't work",
              title: "Important Discoveries",
              type: "string",
            },
            next_steps: {
              description:
                "Specific actions needed to complete the task.\nAny blockers or open questions to resolve.\nPriority order if multiple steps remain",
              title: "Next Steps",
              type: "string",
            },
            context_to_preserve: {
              description:
                "User preferences or style requirements.\nDomain-specific details that aren't obvious.\nAny promises made to the user",
              title: "Context To Preserve",
              type: "string",
            },
          },
          required: [
            "task_overview",
            "current_state",
            "important_discoveries",
            "next_steps",
            "context_to_preserve",
          ],
          title: "SummarySchema",
          type: "object",
        },
        toolResultLimit: 50000,
        compressionFallbackToTruncation: true,
        compressionToolEnabled: false,
        maxImageNum: 5,
      },
      reactConfig: {
        maxIters: 50,
        structuredOutputGraceIters: 5,
        stopOnReject: false,
        interruptionMessage: "I notice the interruption. How can I help you?",
        interruptionRaiseCancelledError: false,
      },
      inviteConfig: {
        invitable: false,
        inviteDescription: null,
      },
    };
    expect(AGENT_CHAT_CONFIG_DEFAULTS).toEqual(expected);
  });
});

describe("diffFieldKeys 草稿逐字段对比", () => {
  it("选中项与草稿全等:无改动键", () => {
    expect(diffFieldKeys(AGENT, AGENT)).toEqual([]);
  });

  it("全字段偏离:返回全部扁平字段键且按声明顺序排列", () => {
    const draft: AdminAgentView = {
      ...AGENT,
      name: "示例 agent 乙",
      systemPrompt: "改过的提示词",
      chatConfig: {
        contextConfig: {
          triggerRatio: 0.5,
          reserveRatio: 0.2,
          contextBufferRatio: 0.5,
          compressionPrompt: "改过的压缩模板",
          summaryTemplate: "改过的摘要模板",
          summarySchema: {
            description: "改",
            properties: {},
            required: [],
            title: "改",
            type: "object",
          },
          toolResultLimit: 100,
          compressionFallbackToTruncation: false,
          compressionToolEnabled: true,
          maxImageNum: 3,
        },
        reactConfig: {
          maxIters: 10,
          structuredOutputGraceIters: 2,
          stopOnReject: true,
          interruptionMessage: "改过的中断文案",
          interruptionRaiseCancelledError: true,
        },
        inviteConfig: {
          invitable: true,
          inviteDescription: "借用说明",
        },
      },
    };
    expect(diffFieldKeys(AGENT, draft)).toEqual([
      "name",
      "systemPrompt",
      "triggerRatio",
      "reserveRatio",
      "contextBufferRatio",
      "compressionPrompt",
      "summaryTemplate",
      "summarySchema",
      "toolResultLimit",
      "compressionFallbackToTruncation",
      "compressionToolEnabled",
      "maxImageNum",
      "maxIters",
      "structuredOutputGraceIters",
      "stopOnReject",
      "interruptionMessage",
      "interruptionRaiseCancelledError",
      "invitable",
      "inviteDescription",
    ]);
  });

  it("仅名称偏离:只返回 name", () => {
    expect(diffFieldKeys(AGENT, { ...AGENT, name: "乙" })).toEqual(["name"]);
  });

  it("summarySchema 内容一致(对象引用不同):视为未改动", () => {
    const draft: AdminAgentView = {
      ...AGENT,
      chatConfig: {
        ...AGENT_CHAT_CONFIG_DEFAULTS,
        contextConfig: {
          ...AGENT_CHAT_CONFIG_DEFAULTS.contextConfig,
          summarySchema: JSON.parse(
            JSON.stringify(
              AGENT_CHAT_CONFIG_DEFAULTS.contextConfig.summarySchema,
            ),
          ),
        },
      },
    };
    expect(diffFieldKeys(AGENT, draft)).toEqual([]);
  });

  it("summarySchema 内容偏离:返回 summarySchema 键", () => {
    const draft: AdminAgentView = {
      ...AGENT,
      chatConfig: {
        ...AGENT_CHAT_CONFIG_DEFAULTS,
        contextConfig: {
          ...AGENT_CHAT_CONFIG_DEFAULTS.contextConfig,
          summarySchema: {
            ...AGENT_CHAT_CONFIG_DEFAULTS.contextConfig.summarySchema,
            title: "改",
          },
        },
      },
    };
    expect(diffFieldKeys(AGENT, draft)).toEqual(["summarySchema"]);
  });

  it("chatConfig 缺失回退框架默认:回退值参与对比", () => {
    const fallbackSelected = {
      ...AGENT,
      chatConfig: undefined,
    } as unknown as AdminAgentView;
    expect(diffFieldKeys(fallbackSelected, AGENT)).toEqual([]);
    expect(diffFieldKeys(fallbackSelected, { ...AGENT, name: "乙" })).toEqual([
      "name",
    ]);
  });
});

/** 编辑草稿提交门基线:全部字段合法,逐项改坏一个字段断言精确拦截键。 */
const VALID_AGENT: AdminAgentView = {
  id: "agt-1",
  name: "示例 agent 甲",
  systemPrompt: "提示词原文",
  createdAt: "2026-12-01T10:00:00",
  editable: true,
  chatConfig: {
    contextConfig: {
      triggerRatio: 0.8,
      reserveRatio: 0.1,
      contextBufferRatio: 0.2,
      compressionPrompt: "模板",
      summaryTemplate: "模板",
      summarySchema: {},
      toolResultLimit: 50000,
      compressionFallbackToTruncation: true,
      compressionToolEnabled: false,
      maxImageNum: 5,
    },
    reactConfig: {
      maxIters: 50,
      structuredOutputGraceIters: 5,
      stopOnReject: false,
      interruptionMessage: "中断文案",
      interruptionRaiseCancelledError: false,
    },
    inviteConfig: {
      invitable: false,
      inviteDescription: null,
    },
  },
  modelConfigId: "cfg-1",
};

describe("invalidAgentDraftKeys 编辑草稿提交门校验", () => {
  it("合法稿:无拦截键", () => {
    expect(invalidAgentDraftKeys(VALID_AGENT)).toEqual([]);
  });

  it("name 空白拦截", () => {
    expect(invalidAgentDraftKeys({ ...VALID_AGENT, name: "  " })).toEqual([
      "name",
    ]);
  });

  it("未绑定模型拦截:modelConfigId 缺失或空串", () => {
    const noModel = { ...VALID_AGENT, modelConfigId: undefined };
    expect(invalidAgentDraftKeys(noModel)).toEqual(["modelConfigId"]);
    expect(
      invalidAgentDraftKeys({ ...VALID_AGENT, modelConfigId: "" }),
    ).toEqual(["modelConfigId"]);
  });

  it("triggerRatio 界限:0 与超 0.9 拦截,0.9 合法", () => {
    const ratio = (v: number): AdminAgentView => ({
      ...VALID_AGENT,
      chatConfig: {
        ...VALID_AGENT.chatConfig,
        contextConfig: {
          ...VALID_AGENT.chatConfig.contextConfig,
          triggerRatio: v,
        },
      },
    });
    // triggerRatio 无效时 reserveRatio(0.1 >= trigger)必然连带失败
    expect(invalidAgentDraftKeys(ratio(0))).toEqual([
      "triggerRatio",
      "reserveRatio",
    ]);
    expect(invalidAgentDraftKeys(ratio(0.91))).toEqual(["triggerRatio"]);
    expect(invalidAgentDraftKeys(ratio(0.9))).toEqual([]);
  });

  it("reserveRatio 界限:0 / 达上限 / 不小于触发比例均拦截,上限内合法", () => {
    const ratio = (v: number, trigger: number): AdminAgentView => ({
      ...VALID_AGENT,
      chatConfig: {
        ...VALID_AGENT.chatConfig,
        contextConfig: {
          ...VALID_AGENT.chatConfig.contextConfig,
          reserveRatio: v,
          triggerRatio: trigger,
        },
      },
    });
    expect(invalidAgentDraftKeys(ratio(0, 0.8))).toEqual(["reserveRatio"]);
    // reserve 达上限时合法触发比例至多 0.9,与「小于触发比例」约束叠加仍只拦 reserve
    expect(invalidAgentDraftKeys(ratio(0.9, 0.8))).toEqual(["reserveRatio"]);
    expect(invalidAgentDraftKeys(ratio(0.8, 0.8))).toEqual(["reserveRatio"]);
    expect(invalidAgentDraftKeys(ratio(0.75, 0.8))).toEqual([]);
    // 触发比例本身超限时保留比例界限仍独立校验:达上限的 reserve 仍入键
    expect(invalidAgentDraftKeys(ratio(0.9, 0.95))).toEqual([
      "triggerRatio",
      "reserveRatio",
    ]);
  });

  it("contextBufferRatio 界限:负数与超 1 拦截,0 与 1 合法", () => {
    const buffer = (v: number): AdminAgentView => ({
      ...VALID_AGENT,
      chatConfig: {
        ...VALID_AGENT.chatConfig,
        contextConfig: {
          ...VALID_AGENT.chatConfig.contextConfig,
          contextBufferRatio: v,
        },
      },
    });
    expect(invalidAgentDraftKeys(buffer(-0.1))).toEqual(["contextBufferRatio"]);
    expect(invalidAgentDraftKeys(buffer(1.1))).toEqual(["contextBufferRatio"]);
    expect(invalidAgentDraftKeys(buffer(0))).toEqual([]);
    expect(invalidAgentDraftKeys(buffer(1))).toEqual([]);
  });

  it("toolResultLimit:非整数与负数拦截,0 合法", () => {
    const limit = (v: number): AdminAgentView => ({
      ...VALID_AGENT,
      chatConfig: {
        ...VALID_AGENT.chatConfig,
        contextConfig: {
          ...VALID_AGENT.chatConfig.contextConfig,
          toolResultLimit: v,
        },
      },
    });
    expect(invalidAgentDraftKeys(limit(0.5))).toEqual(["toolResultLimit"]);
    expect(invalidAgentDraftKeys(limit(-1))).toEqual(["toolResultLimit"]);
    expect(invalidAgentDraftKeys(limit(0))).toEqual([]);
  });

  it("maxImageNum:负数与非整数拦截,0 合法", () => {
    const num = (v: number): AdminAgentView => ({
      ...VALID_AGENT,
      chatConfig: {
        ...VALID_AGENT.chatConfig,
        contextConfig: {
          ...VALID_AGENT.chatConfig.contextConfig,
          maxImageNum: v,
        },
      },
    });
    expect(invalidAgentDraftKeys(num(-1))).toEqual(["maxImageNum"]);
    expect(invalidAgentDraftKeys(num(0.5))).toEqual(["maxImageNum"]);
    expect(invalidAgentDraftKeys(num(0))).toEqual([]);
  });

  it("maxIters:非整数与 0 拦截,1 合法", () => {
    const iters = (v: number): AdminAgentView => ({
      ...VALID_AGENT,
      chatConfig: {
        ...VALID_AGENT.chatConfig,
        reactConfig: { ...VALID_AGENT.chatConfig.reactConfig, maxIters: v },
      },
    });
    expect(invalidAgentDraftKeys(iters(0.5))).toEqual(["maxIters"]);
    expect(invalidAgentDraftKeys(iters(0))).toEqual(["maxIters"]);
    expect(invalidAgentDraftKeys(iters(1))).toEqual([]);
  });

  it("structuredOutputGraceIters:非整数与 0 拦截,1 合法", () => {
    const grace = (v: number): AdminAgentView => ({
      ...VALID_AGENT,
      chatConfig: {
        ...VALID_AGENT.chatConfig,
        reactConfig: {
          ...VALID_AGENT.chatConfig.reactConfig,
          structuredOutputGraceIters: v,
        },
      },
    });
    expect(invalidAgentDraftKeys(grace(0.5))).toEqual([
      "structuredOutputGraceIters",
    ]);
    expect(invalidAgentDraftKeys(grace(0))).toEqual([
      "structuredOutputGraceIters",
    ]);
    expect(invalidAgentDraftKeys(grace(1))).toEqual([]);
  });

  it("借用文案门:开启借用且文案缺失/纯空白拦截,关闭借用不拦截", () => {
    const invite = (
      invitable: boolean,
      inviteDescription: string | null,
    ): AdminAgentView => ({
      ...VALID_AGENT,
      chatConfig: {
        ...VALID_AGENT.chatConfig,
        inviteConfig: { invitable, inviteDescription },
      },
    });
    expect(invalidAgentDraftKeys(invite(true, null))).toEqual([
      "inviteDescription",
    ]);
    expect(invalidAgentDraftKeys(invite(true, "  "))).toEqual([
      "inviteDescription",
    ]);
    expect(invalidAgentDraftKeys(invite(true, "借用说明"))).toEqual([]);
    expect(invalidAgentDraftKeys(invite(false, null))).toEqual([]);
  });
});

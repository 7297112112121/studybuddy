/**
 * admin 特性共享纯函数与常量:框架配置默认值镜像(新建占位与恢复默认
 * 共用)、草稿逐字段对比与客户端提交门校验;无 React 依赖。
 */
import type { AdminAgentView, AgentChatConfigView } from "@/feature/admin/validation";
import type { AdminToolView, McpConnectionConfig } from "@/feature/tool/validation";
import {
  CONTEXT_BUFFER_RATIO_MAX,
  CONTEXT_RESERVE_RATIO_MAX,
  CONTEXT_TOOL_RESULT_LIMIT_MIN,
  CONTEXT_TRIGGER_RATIO_MAX,
  REACT_GRACE_ITERS_MIN,
  REACT_MAX_ITERS_MIN,
} from "@/feature/admin/validation";
import { POSITION_NAME_MAX, POSITION_PROMPT_MAX } from "@/feature/position/validation";

/** 模型配置编辑草稿(apiKey 只写不读:编辑回显恒空,空串提交 = 保留旧值)。 */
export type ModelConfigDraft = {
  id: string;
  name: string;
  providerType: string;
  model: string;
  apiKey: string;
  baseUrl: string;
};

/** 模型配置草稿客户端提交门:必填字段逐项拦截,返回字段键数组;
 *  apiKey 仅新建必填(编辑留空语义 = 保留旧值)。 */
export function invalidModelConfigDraftKeys(
  draft: ModelConfigDraft,
  isNew: boolean,
): string[] {
  const keys: string[] = [];
  if (draft.name.trim() === "") {
    keys.push("name");
  }
  if (draft.providerType === "") {
    keys.push("providerType");
  }
  if (draft.model.trim() === "") {
    keys.push("model");
  }
  if (isNew && draft.apiKey.trim() === "") {
    keys.push("apiKey");
  }
  return keys;
}

/** 职位草稿客户端提交门:必填与长度上限逐项拦截(BR-02/BR-03),
 *  返回字段键数组。 */
export function invalidPositionDraftKeys(draft: PositionDraft): string[] {
  const keys: string[] = [];
  if (draft.name.trim() === "" || draft.name.length > POSITION_NAME_MAX) {
    keys.push("name");
  }
  if (
    draft.basePrompt.trim() === "" ||
    draft.basePrompt.length > POSITION_PROMPT_MAX
  ) {
    keys.push("basePrompt");
  }
  return keys;
}

/** 框架配置默认值镜像(AgentScope AgentData 工厂默认,camelCase):
 *  改动即有意变更,框架升级默认值漂移须同步本表;长模板与 summarySchema
 *  为框架出厂逐字文本(2.0.12 ContextConfig 导出),勿截断勿改写。 */
export const AGENT_CHAT_CONFIG_DEFAULTS: AgentChatConfigView = {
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

/** 草稿与选中项的扁平字段键全集:对比与字段级错误呈现共用键空间。 */
const SCALAR_FIELD_KEYS = [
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
] as const;

/** 选中项/草稿 → 扁平字段记录(键空间同 SCALAR_FIELD_KEYS);对象值经
 *  序列化参与对比(summarySchema 编辑后内容一致即视为未改动)。 */
function flattenConfig(view: AdminAgentView): Record<string, unknown> {
  const chat = view.chatConfig ?? AGENT_CHAT_CONFIG_DEFAULTS;
  return {
    name: view.name,
    systemPrompt: view.systemPrompt,
    ...chat.contextConfig,
    ...chat.reactConfig,
    ...chat.inviteConfig,
  };
}

function serialize(value: unknown): unknown {
  return value !== null && typeof value === "object"
    ? JSON.stringify(value)
    : value;
}

/** 逐字段对比选中项与草稿,返回有改动的扁平字段键集合(未保存高亮自证)。 */
export function diffFieldKeys(
  selected: AdminAgentView,
  draft: AdminAgentView,
): string[] {
  const before = flattenConfig(selected);
  const after = flattenConfig(draft);
  return SCALAR_FIELD_KEYS.filter(
    (key) => serialize(before[key]) !== serialize(after[key]),
  );
}

/** 编辑草稿客户端提交门校验:返回未过界限/交叉约束的扁平字段键集合;
 *  界限引用 validation/admin 单一来源,服务端复验(adminAgentChatConfigSchema)
 *  是第二道防线,两处界限勿复写字面值。 */
export function invalidAgentDraftKeys(draft: AdminAgentView): string[] {
  const keys: string[] = [];
  if (draft.name.trim() === "") {
    keys.push("name");
  }
  // 业务裁决:agent 配置必须绑定模型,未选不能保存
  if (draft.modelConfigId === undefined || draft.modelConfigId === "") {
    keys.push("modelConfigId");
  }
  const context = draft.chatConfig.contextConfig;
  if (
    context.triggerRatio <= 0 ||
    context.triggerRatio > CONTEXT_TRIGGER_RATIO_MAX
  ) {
    keys.push("triggerRatio");
  }
  if (
    context.reserveRatio <= 0 ||
    context.reserveRatio >= CONTEXT_RESERVE_RATIO_MAX ||
    context.reserveRatio >= context.triggerRatio
  ) {
    keys.push("reserveRatio");
  }
  if (
    context.contextBufferRatio < 0 ||
    context.contextBufferRatio > CONTEXT_BUFFER_RATIO_MAX
  ) {
    keys.push("contextBufferRatio");
  }
  if (
    !Number.isInteger(context.toolResultLimit) ||
    context.toolResultLimit < CONTEXT_TOOL_RESULT_LIMIT_MIN
  ) {
    keys.push("toolResultLimit");
  }
  if (!Number.isInteger(context.maxImageNum) || context.maxImageNum < 0) {
    keys.push("maxImageNum");
  }
  if (
    !Number.isInteger(draft.chatConfig.reactConfig.maxIters) ||
    draft.chatConfig.reactConfig.maxIters < REACT_MAX_ITERS_MIN
  ) {
    keys.push("maxIters");
  }
  if (
    !Number.isInteger(
      draft.chatConfig.reactConfig.structuredOutputGraceIters,
    ) ||
    draft.chatConfig.reactConfig.structuredOutputGraceIters <
      REACT_GRACE_ITERS_MIN
  ) {
    keys.push("structuredOutputGraceIters");
  }
  if (
    draft.chatConfig.inviteConfig.invitable &&
    (draft.chatConfig.inviteConfig.inviteDescription ?? "").trim() === ""
  ) {
    keys.push("inviteDescription");
  }
  return keys;
}

/** 工具表单草稿:连接配置可变区以文本承载(JSON 串),提交时折算回契约形状。 */
export type ToolDraft = {
  name: string;
  description: string;
  isTeamDeveloped: boolean;
  transport: "stdio" | "streamable_http";
  url: string;
  headersText: string;
  command: string;
  argsText: string;
  envText: string;
};

/** 新建 mcp 工具占位草稿(transport 默认 HTTP)。 */
export const EMPTY_TOOL_DRAFT: ToolDraft = {
  name: "",
  description: "",
  isTeamDeveloped: false,
  transport: "streamable_http",
  url: "",
  headersText: "",
  command: "",
  argsText: "",
  envText: "",
};

/** 工具视图 → 表单草稿还原(连接配置折算为文本承载;连接为 null 的
 *  内部工具不进编辑表单,草稿占位即可)。 */
export function toolDraftFromView(view: AdminToolView): ToolDraft {
  const config = view.connectionConfig;
  if (config === null) {
    return EMPTY_TOOL_DRAFT;
  }
  const base = {
    name: view.name,
    description: view.description,
    isTeamDeveloped: view.isTeamDeveloped,
  };
  return config.transport === "stdio"
    ? {
        ...base,
        transport: "stdio",
        url: "",
        headersText: "",
        command: config.command,
        argsText: JSON.stringify(config.args ?? [], null, 2),
        envText: JSON.stringify(config.env ?? {}, null, 2),
      }
    : {
        ...base,
        transport: "streamable_http",
        url: config.url,
        headersText: JSON.stringify(config.headers ?? {}, null, 2),
        command: "",
        argsText: "",
        envText: "",
      };
}

/** 工具草稿客户端提交门:必填与 JSON 可变区逐项拦截,返回字段键数组;
 *  env/headers 空白视为省略键不校验,不合法即拦截。 */
export function invalidToolDraftKeys(draft: ToolDraft): string[] {
  const keys: string[] = [];
  if (draft.name.trim() === "") {
    keys.push("name");
  }
  if (draft.transport === "stdio") {
    if (draft.command.trim() === "") {
      keys.push("command");
    }
    // 可选 JSON 区留空合法(折算省略键),仅非空的非法形状拦截
    const args = parseJsonText(draft.argsText);
    if (args !== null && !isStringArray(args)) {
      keys.push("args");
    }
    const env = parseJsonText(draft.envText);
    if (env !== null && !isStringRecord(env)) {
      keys.push("env");
    }
  } else {
    if (draft.url.trim() === "") {
      keys.push("url");
    }
    const headers = parseJsonText(draft.headersText);
    if (headers !== null && !isStringRecord(headers)) {
      keys.push("headers");
    }
  }
  return keys;
}

/** 工具草稿连接配置折算:JSON 文本还原为契约形状,空数组与空对象省略键,
 *  与服务端 mcp 连接配置契约(mcpConnectionConfigSchema)对齐。 */
export function toolDraftToConnectionConfig(
  draft: ToolDraft,
): McpConnectionConfig {
  if (draft.transport === "stdio") {
    const args = parseJsonText(draft.argsText);
    const env = parseJsonText(draft.envText);
    return {
      transport: "stdio",
      command: draft.command,
      ...(isStringArray(args) && args.length > 0 ? { args } : {}),
      ...(isStringRecord(env) && Object.keys(env).length > 0 ? { env } : {}),
    };
  }
  const headers = parseJsonText(draft.headersText);
  return {
    transport: "streamable_http",
    url: draft.url,
    ...(isStringRecord(headers) && Object.keys(headers).length > 0
      ? { headers }
      : {}),
  };
}

/** JSON 文本解析:空白视为空值归 null,解析失败亦归 null。 */
function parseJsonText(text: string): unknown {
  if (text.trim() === "") {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((item) => typeof item === "string")
  );
}

/** 职位编辑草稿(名称与基础提示词两字段,整表单受控)。 */
export type PositionDraft = {
  id: string;
  name: string;
  basePrompt: string;
};

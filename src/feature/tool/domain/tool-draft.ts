/**
 * 工具表单草稿纯函数:连接配置可变区以文本承载(JSON 串),草稿还原、
 * 提交门校验与折算回契约形状;无 React 依赖。
 */
import type {
  AdminToolView,
  McpConnectionConfig,
} from "@/feature/tool/validation";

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

/** 联网搜索密钥提交门(AXY-58 骨架,实现归 plan_and_implement):首次
 *  未配置留空拦截,已配置留空视为保留旧值。 */
export function invalidToolCredentialKeys(
  _apiKey: string,
  _hasCredential: boolean,
): string[] {
  throw new Error("AXY-58 TODO: invalidToolCredentialKeys");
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

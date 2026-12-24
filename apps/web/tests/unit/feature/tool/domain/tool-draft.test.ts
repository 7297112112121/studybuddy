/**
 * admin 工具表单草稿单测:占位草稿、视图还原、提交门与连接配置折算。
 */
import { describe, expect, it } from "vitest";

import type { AdminToolView } from "@/feature/tool/validation";
import {
  EMPTY_TOOL_DRAFT,
  invalidToolDraftKeys,
  toolDraftFromView,
  toolDraftToConnectionConfig,
  type ToolDraft,
} from "@/feature/tool/domain/tool-draft";

// ── 工具表单草稿家族:还原 / 提交门 / 连接配置折算(变异门禁补口) ──

/** 工具视图造数:连接配置参数化,其余字段全显式。 */
function toolView(
  connectionConfig: AdminToolView["connectionConfig"],
): AdminToolView {
  return {
    id: "tool-2",
    category: "mcp",
    key: null,
    name: "代码运行器",
    description: "stdio 形态 mcp 工具",
    enabled: false,
    toolGroupKey: null,
    isTeamDeveloped: false,
    connectionConfig,
    hasCredential: false,
    createdAt: "2026-12-08T10:00:00",
    updatedAt: "2026-12-08T10:00:00",
  };
}

const STDIO_FULL_CONFIG = {
  transport: "stdio" as const,
  command: "docker",
  args: ["run", "srv"],
  env: { TMP_DIR: "/tmp" },
};

const HTTP_FULL_CONFIG = {
  transport: "streamable_http" as const,
  url: "http://mcp.example",
  headers: { "X-Trace": "b" },
};

function toolDraft(overrides: Partial<ToolDraft>): ToolDraft {
  return { ...EMPTY_TOOL_DRAFT, ...overrides };
}

describe("EMPTY_TOOL_DRAFT 新建占位草稿字面值(改动即有意变更,须同步本测试)", () => {
  it("占位草稿逐字段等于契约字面值(transport 默认 HTTP)", () => {
    expect(EMPTY_TOOL_DRAFT).toEqual({
      name: "",
      description: "",
      isTeamDeveloped: false,
      transport: "streamable_http",
      url: "",
      headersText: "",
      command: "",
      argsText: "",
      envText: "",
    });
  });
});

describe("toolDraftFromView 工具视图还原", () => {
  it("stdio 全量:命令与 JSON 可变区逐字还原", () => {
    expect(toolDraftFromView(toolView(STDIO_FULL_CONFIG))).toEqual({
      name: "代码运行器",
      description: "stdio 形态 mcp 工具",
      isTeamDeveloped: false,
      transport: "stdio",
      url: "",
      headersText: "",
      command: "docker",
      argsText: '[\n  "run",\n  "srv"\n]',
      envText: '{\n  "TMP_DIR": "/tmp"\n}',
    });
  });

  it("stdio 缺省可变区:args/env 折算为空数组与空对象文本", () => {
    expect(
      toolDraftFromView(toolView({ transport: "stdio", command: "docker" })),
    ).toEqual(
      expect.objectContaining({
        transport: "stdio",
        command: "docker",
        argsText: "[]",
        envText: "{}",
      }),
    );
  });

  it("http 全量:URL 与 headers 文本还原,stdio 区清空", () => {
    expect(toolDraftFromView(toolView(HTTP_FULL_CONFIG))).toEqual({
      name: "代码运行器",
      description: "stdio 形态 mcp 工具",
      isTeamDeveloped: false,
      transport: "streamable_http",
      url: "http://mcp.example",
      headersText: '{\n  "X-Trace": "b"\n}',
      command: "",
      argsText: "",
      envText: "",
    });
  });

  it("http 缺省 headers:折算为空对象文本", () => {
    expect(
      toolDraftFromView(
        toolView({ transport: "streamable_http", url: "http://mcp.example" }),
      ),
    ).toEqual(expect.objectContaining({ headersText: "{}" }));
  });

  it("连接为 null 的内部工具:返回空占位草稿逐字面值", () => {
    expect(toolDraftFromView(toolView(null))).toEqual({
      name: "",
      description: "",
      isTeamDeveloped: false,
      transport: "streamable_http",
      url: "",
      headersText: "",
      command: "",
      argsText: "",
      envText: "",
    });
  });
});

describe("invalidToolDraftKeys 工具草稿提交门", () => {
  it("全齐 stdio 稿:无拦截键", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "代码运行器",
          transport: "stdio",
          command: "docker",
        }),
      ),
    ).toEqual([]);
  });

  it("全齐 http 稿:无拦截键", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({ name: "x", transport: "streamable_http", url: "http://x" }),
      ),
    ).toEqual([]);
  });

  it("name 纯空白拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "  ",
          transport: "streamable_http",
          url: "http://x",
        }),
      ),
    ).toEqual(["name"]);
  });

  it("stdio command 纯空白拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({ name: "x", transport: "stdio", command: " " }),
      ),
    ).toEqual(["command"]);
  });

  it("stdio args 非字符串数组拦截(数字元素与混合元素)", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          argsText: "[1]",
        }),
      ),
    ).toEqual(["args"]);
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          argsText: '["a", 1]',
        }),
      ),
    ).toEqual(["args"]);
  });

  it("stdio args 纯空白视为省略键不拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          argsText: "   ",
        }),
      ),
    ).toEqual([]);
  });

  it("stdio env 混合值记录(部分非字符串)拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          envText: '{"ok":"v","bad":1}',
        }),
      ),
    ).toEqual(["env"]);
  });

  it("stdio args 合法字符串数组不拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          argsText: '["run"]',
        }),
      ),
    ).toEqual([]);
  });

  it("stdio args 非法 JSON 视为省略键不拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          argsText: "{oops",
        }),
      ),
    ).toEqual([]);
  });

  it("stdio env 非字符串记录拦截(值非字符串与非对象文本)", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          envText: '{"count":1}',
        }),
      ),
    ).toEqual(["env"]);
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          envText: "5",
        }),
      ),
    ).toEqual(["env"]);
  });

  it("stdio env 合法记录不拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          envText: '{"TMP_DIR":"/tmp"}',
        }),
      ),
    ).toEqual([]);
  });

  it("stdio env 非法 JSON 视为省略键不拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "stdio",
          command: "c",
          envText: "{oops",
        }),
      ),
    ).toEqual([]);
  });

  it("http url 纯空白拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({ name: "x", transport: "streamable_http", url: "  " }),
      ),
    ).toEqual(["url"]);
  });

  it("http headers 非字符串记录拦截(值非字符串与非对象文本)", () => {
    const draft = {
      name: "x",
      transport: "streamable_http" as const,
      url: "http://x",
    };
    expect(
      invalidToolDraftKeys(toolDraft({ ...draft, headersText: '{"a":1}' })),
    ).toEqual(["headers"]);
    expect(
      invalidToolDraftKeys(toolDraft({ ...draft, headersText: "5" })),
    ).toEqual(["headers"]);
  });

  it("http headers 合法记录不拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "streamable_http",
          url: "http://x",
          headersText: '{"X-Trace":"b"}',
        }),
      ),
    ).toEqual([]);
  });

  it("http headers 非法 JSON 视为省略键不拦截", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: "x",
          transport: "streamable_http",
          url: "http://x",
          headersText: "{oops",
        }),
      ),
    ).toEqual([]);
  });

  it("全空 stdio 稿按声明顺序逐项拦截", () => {
    expect(invalidToolDraftKeys(toolDraft({ transport: "stdio" }))).toEqual([
      "name",
      "command",
    ]);
  });

  it("全空 http 稿按声明顺序逐项拦截", () => {
    expect(invalidToolDraftKeys(toolDraft({}))).toEqual(["name", "url"]);
  });

  it("http 双缺陷稿:name 与 headers 同入拦截键", () => {
    expect(
      invalidToolDraftKeys(
        toolDraft({
          name: " ",
          transport: "streamable_http",
          url: "http://x",
          headersText: '{"a":1}',
        }),
      ),
    ).toEqual(["name", "headers"]);
  });
});

describe("toolDraftToConnectionConfig 连接配置折算", () => {
  it("stdio 全量折算:JSON 文本还原为契约形状", () => {
    expect(
      toolDraftToConnectionConfig(
        toolDraft({
          transport: "stdio",
          command: "docker",
          argsText: '["run", "srv"]',
          envText: '{"TMP_DIR":"/tmp"}',
        }),
      ),
    ).toEqual({
      transport: "stdio",
      command: "docker",
      args: ["run", "srv"],
      env: { TMP_DIR: "/tmp" },
    });
  });

  it("stdio 空数组与空对象省略键", () => {
    expect(
      toolDraftToConnectionConfig(
        toolDraft({
          transport: "stdio",
          command: "docker",
          argsText: "[]",
          envText: "{}",
        }),
      ),
    ).toEqual({ transport: "stdio", command: "docker" });
  });

  it("http 全量折算:headers 还原为契约形状", () => {
    expect(
      toolDraftToConnectionConfig(
        toolDraft({
          transport: "streamable_http",
          url: "http://mcp.example",
          headersText: '{"X-Trace":"b"}',
        }),
      ),
    ).toEqual({
      transport: "streamable_http",
      url: "http://mcp.example",
      headers: { "X-Trace": "b" },
    });
  });

  it("http 空对象 headers 省略键", () => {
    expect(
      toolDraftToConnectionConfig(
        toolDraft({
          transport: "streamable_http",
          url: "http://mcp.example",
          headersText: "{}",
        }),
      ),
    ).toEqual({ transport: "streamable_http", url: "http://mcp.example" });
  });

  it("http headers 留空省略键", () => {
    expect(
      toolDraftToConnectionConfig(
        toolDraft({ transport: "streamable_http", url: "http://mcp.example" }),
      ),
    ).toEqual({ transport: "streamable_http", url: "http://mcp.example" });
  });
});

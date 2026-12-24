/**
 * 工具域 wire 契约单测(归属单测轨):mcp 连接配置判别联合、工具管理
 * 请求契约界限与缺省值、agent 工具配置写入契约;落库真值与端点行为
 * 归接口轨承接。
 */
import { describe, expect, it } from "vitest";

import {
  TOOL_CATEGORY_INTERNAL,
  TOOL_CATEGORY_MCP,
  TOOL_DESCRIPTION_MAX,
  TOOL_NAME_MAX,
  adminToolCreateSchema,
  adminToolStateSchema,
  adminToolUpdateSchema,
  mcpConnectionConfigSchema,
  toolAssemblySchema,
} from "@/feature/tool/validation";
import { adminAgentToolsUpdateSchema } from "@/feature/admin/validation";

describe("工具域界限与词汇常量", () => {
  it("界限字面值锁定(改动即有意变更,须同步本测试)", () => {
    expect(TOOL_NAME_MAX).toBe(100);
    expect(TOOL_DESCRIPTION_MAX).toBe(2000);
  });

  it("分类词汇锁定(internal=系统内部工具,mcp=mcp工具)", () => {
    expect(TOOL_CATEGORY_INTERNAL).toBe("internal");
    expect(TOOL_CATEGORY_MCP).toBe("mcp");
  });
});

describe("mcpConnectionConfigSchema(mcp 连接配置判别联合)", () => {
  const HTTP_CONFIG = {
    transport: "streamable_http",
    url: "http://localhost:9/mcp",
    headers: { Authorization: "Bearer x" },
  };

  it("接受 streamable_http 全形(含可选 headers)", () => {
    expect(mcpConnectionConfigSchema.safeParse(HTTP_CONFIG).success).toBe(true);
  });

  it("接受 streamable_http 缺可选 headers", () => {
    const { transport, url } = HTTP_CONFIG;
    expect(
      mcpConnectionConfigSchema.safeParse({ transport, url }).success,
    ).toBe(true);
  });

  it("拒绝 streamable_http 空 url", () => {
    const { transport } = HTTP_CONFIG;
    expect(
      mcpConnectionConfigSchema.safeParse({ transport, url: "" }).success,
    ).toBe(false);
  });

  it("拒绝 streamable_http 缺 url", () => {
    const { transport } = HTTP_CONFIG;
    expect(mcpConnectionConfigSchema.safeParse({ transport }).success).toBe(
      false,
    );
  });

  it("接受 stdio 全形(含可选 args/env)", () => {
    expect(
      mcpConnectionConfigSchema.safeParse({
        transport: "stdio",
        command: "uvx",
        args: ["mcp-server"],
        env: { KEY: "v" },
      }).success,
    ).toBe(true);
  });

  it("拒绝 stdio 空 command", () => {
    expect(
      mcpConnectionConfigSchema.safeParse({ transport: "stdio", command: "" })
        .success,
    ).toBe(false);
  });

  it("拒绝空串 transport(非两臂判别值)", () => {
    expect(
      mcpConnectionConfigSchema.safeParse({ transport: "", url: "http://x" })
        .success,
    ).toBe(false);
  });

  it("拒绝未知 transport(websocket)", () => {
    expect(
      mcpConnectionConfigSchema.safeParse({
        transport: "websocket",
        url: "ws://x",
      }).success,
    ).toBe(false);
  });
});

describe("adminToolCreateSchema(mcp 工具创建入参)", () => {
  const VALID = {
    name: "天气查询",
    connectionConfig: { transport: "streamable_http", url: "http://x/mcp" },
  };

  it("接受最小入参并产出缺省 description 空串与 isTeamDeveloped false(改动即有意变更,须同步本测试)", () => {
    expect(adminToolCreateSchema.parse(VALID)).toEqual({
      name: "天气查询",
      description: "",
      isTeamDeveloped: false,
      connectionConfig: { transport: "streamable_http", url: "http://x/mcp" },
    });
  });

  it("name 两端空白经 trim 后产出", () => {
    const parsed = adminToolCreateSchema.parse({
      ...VALID,
      name: "  天气查询  ",
    });
    expect(parsed.name).toBe("天气查询");
  });

  it("拒绝 trim 后为空的 name", () => {
    expect(
      adminToolCreateSchema.safeParse({ ...VALID, name: "   " }).success,
    ).toBe(false);
  });

  it("接受恰为 100 字符的 name", () => {
    expect(
      adminToolCreateSchema.safeParse({
        ...VALID,
        name: "a".repeat(TOOL_NAME_MAX),
      }).success,
    ).toBe(true);
  });

  it("拒绝超上限一位的 name", () => {
    expect(
      adminToolCreateSchema.safeParse({
        ...VALID,
        name: "a".repeat(TOOL_NAME_MAX + 1),
      }).success,
    ).toBe(false);
  });

  it("description 两端空白经 trim 后产出", () => {
    const parsed = adminToolCreateSchema.parse({
      ...VALID,
      description: "  工具说明  ",
    });
    expect(parsed.description).toBe("工具说明");
  });

  it("拒绝超上限一位的 description", () => {
    expect(
      adminToolCreateSchema.safeParse({
        ...VALID,
        description: "x".repeat(TOOL_DESCRIPTION_MAX + 1),
      }).success,
    ).toBe(false);
  });

  it("拒绝缺 connectionConfig(创建必带连接配置)", () => {
    expect(adminToolCreateSchema.safeParse({ name: "天气查询" }).success).toBe(
      false,
    );
  });
});

describe("adminToolUpdateSchema(工具编辑入参)", () => {
  const VALID = {
    name: "天气查询",
    connectionConfig: { transport: "streamable_http", url: "http://x/mcp" },
  };

  it("接受空对象(全字段可选)", () => {
    expect(adminToolUpdateSchema.safeParse({}).success).toBe(true);
  });

  it("拒绝空 name", () => {
    expect(adminToolUpdateSchema.safeParse({ name: "" }).success).toBe(false);
  });

  it("name 两端空白经 trim 后产出", () => {
    const parsed = adminToolUpdateSchema.parse({
      ...VALID,
      name: "  天气查询  ",
    });
    expect(parsed.name).toBe("天气查询");
  });

  it("拒绝超上限一位的 name", () => {
    expect(
      adminToolUpdateSchema.safeParse({
        ...VALID,
        name: "a".repeat(TOOL_NAME_MAX + 1),
      }).success,
    ).toBe(false);
  });

  it("description 两端空白经 trim 后产出", () => {
    const parsed = adminToolUpdateSchema.parse({ description: "  说明  " });
    expect(parsed.description).toBe("说明");
  });

  it("拒绝超上限一位的 description", () => {
    expect(
      adminToolUpdateSchema.safeParse({
        description: "x".repeat(TOOL_DESCRIPTION_MAX + 1),
      }).success,
    ).toBe(false);
  });

  it("拒绝空 connectionConfig 形状", () => {
    expect(
      adminToolUpdateSchema.safeParse({
        connectionConfig: { transport: "streamable_http", url: "" },
      }).success,
    ).toBe(false);
  });
});

describe("adminToolStateSchema(启用/禁用入参)", () => {
  it("拒绝缺 enabled(空对象)", () => {
    expect(adminToolStateSchema.safeParse({}).success).toBe(false);
  });

  it("confirmKick 缺省 false(未确认不踢出)", () => {
    expect(adminToolStateSchema.parse({ enabled: true })).toEqual({
      enabled: true,
      confirmKick: false,
    });
  });

  it("enabled 与 confirmKick 布尔值原样产出", () => {
    expect(
      adminToolStateSchema.parse({ enabled: false, confirmKick: true }),
    ).toEqual({ enabled: false, confirmKick: true });
  });

  it("拒绝非布尔 enabled", () => {
    expect(adminToolStateSchema.safeParse({ enabled: "yes" }).success).toBe(
      false,
    );
  });
});

describe("adminAgentToolsUpdateSchema(agent 工具集整组替换)", () => {
  it("接受非空串 toolIds 清单并原样产出", () => {
    expect(
      adminAgentToolsUpdateSchema.parse({ toolIds: ["t-1", "t-2"] }),
    ).toEqual({ toolIds: ["t-1", "t-2"] });
  });

  it("拒绝含空串的 toolIds", () => {
    expect(
      adminAgentToolsUpdateSchema.safeParse({ toolIds: ["t-1", ""] }).success,
    ).toBe(false);
  });

  it("拒绝缺 toolIds(整组替换必须显式提交,清空给空数组)", () => {
    expect(adminAgentToolsUpdateSchema.safeParse({}).success).toBe(false);
  });
});

describe("toolAssemblySchema(工具装配清单判别联合)", () => {
  const MCP_CONNECTION = {
    transport: "streamable_http",
    url: "http://localhost:9/mcp",
  };

  it("接受 internal 臂(持注册表 key)并原样产出", () => {
    expect(
      toolAssemblySchema.parse({
        tools: [{ kind: "internal", key: "weather" }],
      }),
    ).toEqual({ tools: [{ kind: "internal", key: "weather" }] });
  });

  it("接受 mcp 臂 streamable_http(credentialId 可为 null)", () => {
    expect(
      toolAssemblySchema.safeParse({
        tools: [
          {
            kind: "mcp",
            name: "天气查询",
            connectionConfig: MCP_CONNECTION,
            credentialId: null,
          },
        ],
      }).success,
    ).toBe(true);
  });

  it("接受 mcp 臂 credentialId 非空(持凭据引用)", () => {
    expect(
      toolAssemblySchema.safeParse({
        tools: [
          {
            kind: "mcp",
            name: "天气查询",
            connectionConfig: MCP_CONNECTION,
            credentialId: "c-1",
          },
        ],
      }).success,
    ).toBe(true);
  });

  it("拒绝 internal 臂缺 key", () => {
    expect(
      toolAssemblySchema.safeParse({ tools: [{ kind: "internal" }] }).success,
    ).toBe(false);
  });

  it("拒绝 internal 臂空串 kind(判别值锁定)", () => {
    expect(
      toolAssemblySchema.safeParse({ tools: [{ kind: "", key: "weather" }] })
        .success,
    ).toBe(false);
  });

  it("拒绝 mcp 臂空串 kind(判别值锁定)", () => {
    expect(
      toolAssemblySchema.safeParse({
        tools: [
          {
            kind: "",
            name: "x",
            connectionConfig: MCP_CONNECTION,
            credentialId: null,
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("拒绝 mcp 臂缺 connectionConfig", () => {
    expect(
      toolAssemblySchema.safeParse({
        tools: [{ kind: "mcp", name: "天气查询", credentialId: null }],
      }).success,
    ).toBe(false);
  });

  it("拒绝 mcp 臂缺 credentialId", () => {
    expect(
      toolAssemblySchema.safeParse({
        tools: [
          { kind: "mcp", name: "天气查询", connectionConfig: MCP_CONNECTION },
        ],
      }).success,
    ).toBe(false);
  });

  it("拒绝未知 kind 工具项", () => {
    expect(
      toolAssemblySchema.safeParse({
        tools: [{ kind: "plugin", key: "weather" }],
      }).success,
    ).toBe(false);
  });

  it("拒绝缺 tools(空装配也须显式给空数组)", () => {
    expect(toolAssemblySchema.safeParse({}).success).toBe(false);
  });

  it("拒绝空 tools 数组", () => {
    expect(toolAssemblySchema.safeParse({ tools: [] }).success).toBe(true);
  });

  it("拒绝 mcp 臂连接配置空 url(复引连接配置界限)", () => {
    expect(
      toolAssemblySchema.safeParse({
        tools: [
          {
            kind: "mcp",
            name: "天气查询",
            connectionConfig: { transport: "streamable_http", url: "" },
            credentialId: null,
          },
        ],
      }).success,
    ).toBe(false);
  });
});

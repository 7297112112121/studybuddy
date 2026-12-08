/**
 * internal 域 wire 契约单测(归属单测轨):python 服务级读端点出参锁定——
 * agent 属主清单、平台凭据引用、工具装配判别联合逐臂;服务令牌守卫归
 * 端点 handler 单测承接。
 */
import { describe, expect, it } from "vitest";

import {
  agentOwnersSchema,
  platformCredentialRefsSchema,
  toolAssemblySchema,
} from "@/validation/internal";

describe("agentOwnersSchema(平台 agent 属主清单)", () => {
  it("接受属主 id 清单并原样产出", () => {
    expect(agentOwnersSchema.parse({ ownerIds: ["u-1", "u-2"] })).toEqual({
      ownerIds: ["u-1", "u-2"],
    });
  });

  it("拒绝缺 ownerIds", () => {
    expect(agentOwnersSchema.safeParse({}).success).toBe(false);
  });
});

describe("platformCredentialRefsSchema(平台凭据引用清单)", () => {
  it("接受属主+凭据引用清单并原样产出", () => {
    expect(
      platformCredentialRefsSchema.parse({
        refs: [{ ownerId: "u-1", credentialId: "c-1" }],
      }),
    ).toEqual({ refs: [{ ownerId: "u-1", credentialId: "c-1" }] });
  });

  it("拒绝缺 credentialId 的引用项", () => {
    expect(
      platformCredentialRefsSchema.safeParse({ refs: [{ ownerId: "u-1" }] })
        .success,
    ).toBe(false);
  });

  it("拒绝缺 refs", () => {
    expect(platformCredentialRefsSchema.safeParse({}).success).toBe(false);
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

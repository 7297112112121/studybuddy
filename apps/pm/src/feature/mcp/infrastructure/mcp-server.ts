/**
 * MCP server 接线(D-01):官方 SDK createMcpHandler,web 标准 fetch 面,
 * stateless 默认;每请求经工厂构建 McpServer 并注册工具面全集。
 * 认证不内置于 SDK(route 前置验证,userId 经工厂闭包注入)。
 */
import { McpServer } from "@modelcontextprotocol/server";

import { toToolErrorOutcome } from "@/feature/mcp/application/error-mapping";
import { mcpToolSpecs } from "@/feature/mcp/application/registry";

/** 构建已注册工具面的 McpServer 实例(每请求一实例,无跨请求状态) */
export function buildMcpServer(userId: string): McpServer {
  const server = new McpServer({ name: "studybuddy-pm", version: "1.0.0" });
  for (const spec of mcpToolSpecs) {
    server.registerTool(
      spec.name,
      {
        title: spec.title,
        description: spec.description,
        inputSchema: spec.inputSchema,
      },
      async (args) => {
        try {
          const outcome = await spec.handler(
            userId,
            args as Record<string, unknown>,
          );
          return {
            content: [{ type: "text" as const, text: outcome.text }],
            structuredContent: outcome.structured,
          };
        } catch (error) {
          const mapped = toToolErrorOutcome(error);
          return {
            isError: true,
            content: [{ type: "text" as const, text: mapped.text }],
            structuredContent: mapped.structured,
          };
        }
      },
    );
  }
  return server;
}

/**
 * MCP 请求入口(D-02):Bearer 前置验证(verifyToken)→ createMcpHandler
 * stateless fetch;无效/缺失 token 归一 401 明确提示(AC-4),token 不落日志。
 */
import { createMcpHandler } from "@modelcontextprotocol/server";

import { bearerFrom } from "@/app/api/contract";
import { verifyToken } from "@/feature/auth";
import { buildMcpServer } from "@/feature/mcp/infrastructure/mcp-server";
import { ERROR_TEXT } from "@/feature/mcp/application/error-mapping";
import { API_ERROR } from "@/config/error";

/** 认证前置拒绝:归一契约错误形,与统一接口信封同构(AC-4 明确提示) */
function unauthorizedResponse(): Response {
  return Response.json(
    {
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
      message: `凭证缺失或失效:${ERROR_TEXT[API_ERROR.UNAUTHORIZED]}`,
    },
    { status: 401 },
  );
}

/** MCP 交换承载:认证通过后交 SDK stateless fetch,userId 经工厂闭包注入(D-02) */
export async function handleMcpRequest(request: Request): Promise<Response> {
  const bearer = bearerFrom(request);
  const userId = bearer ? await verifyToken(bearer) : null;
  if (!userId) {
    return unauthorizedResponse();
  }
  const handler = createMcpHandler(() => buildMcpServer(userId));
  return handler.fetch(request);
}

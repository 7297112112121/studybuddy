/**
 * MCP streamable HTTP 端点(D-01):薄壳,逻辑归 feature/mcp。
 * GET/DELETE 由 SDK stateless 语义应答(405),仅 POST 承载交换。
 */
import { handleMcpRequest } from "@/feature/mcp";

export async function POST(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}

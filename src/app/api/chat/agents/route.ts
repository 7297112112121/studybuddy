/**
 * agent 列表读端点:转发 python 对当前用户可见的 agent 清单,供会话
 * 选择器定位作用域;python 端无数据返回空列表,不设域码。
 */
import { listAgents } from "@/ai/agent-client";
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withSessionApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => listAgents(cookie),
  );
  return respondWith(result);
}

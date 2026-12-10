/**
 * agent 列表读端点:用户侧角色列表(发布过滤内化发布域服务),供会话
 * 选择器定位作用域;python 端无数据返回空列表,不设域码。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { listVisibleAgents } from "@/feature/agent-publish/application/usecases/service";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withSessionApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => listVisibleAgents(cookie),
  );
  return respondWith(result);
}

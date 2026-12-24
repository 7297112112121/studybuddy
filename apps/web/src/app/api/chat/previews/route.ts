/**
 * agent 消息预览读端点:列可见 agent 逐个取最近会话末条消息文本截断,
 * 供用户端 agent 列表卡片摘要;单 agent 读域失败跳过(聚合用例内化),
 * 不设整体失败臂。
 */
import {
  respondWith,
  withSessionApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import { listVisibleAgents } from "@/feature/agent-publish/application/usecases/service";
import { listAgentPreviews } from "@/feature/chat/application/usecases/previews";

export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withSessionApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async () => {
      const agents = await listVisibleAgents(cookie);
      return listAgentPreviews(agents, cookie);
    },
  );
  return respondWith(result);
}

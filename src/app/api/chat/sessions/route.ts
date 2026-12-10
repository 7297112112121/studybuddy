/**
 * 会话集合端点:列表(GET)与创建(POST);创建以目标角色的模型配置
 * 装配(用户级角色取所属职位绑定,平台级角色取 agent 绑定),绑定缺失
 * 归一模型未配置,回新会话 id。开场提示词装配已随 AXY-29 引导退役移除
 * (过渡期新会话无开场白,主动引导归 AXY-30)。
 */
import { chatCreateSession, listSessions } from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { ApiError } from "@/config/error";
import { getChatSessionModelConfig } from "@/feature/model-config/application/usecases/queries";
import {
  chatSessionCreateSchema,
  chatSessionsQuerySchema,
} from "@/feature/chat/validation";

export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withSessionApiContract(
    request,
    query,
    chatSessionsQuerySchema,
    (_userId, q) => listSessions(q.agentId, cookie),
  );
  return respondWith(result);
}

/** 会话创建写端点:挂到指定 agent,回新会话 id。 */
export async function POST(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    chatSessionCreateSchema,
    async (_userId, input) => {
      const modelConfig = await getChatSessionModelConfig(input.agentId);
      if (modelConfig === null) {
        throw new ApiError(AI_ERROR.MODEL_MISSING);
      }
      const created = await chatCreateSession(
        input.agentId,
        modelConfig,
        cookie,
      );
      return created;
    },
  );
  return respondWith(result);
}

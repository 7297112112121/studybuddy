/**
 * 会话集合端点:列表(GET)与创建(POST);创建以目标 agent 的模型配置
 * 装配(唯一出口:agent 自身绑定),绑定缺失归一模型未配置,回新会话
 * id。(AXY-31:职位绑定臂与引导开场白随域退役移除。)
 */
import { chatCreateSession, listSessions } from "@/share/ai/agent-client";
import { syncOnSessionCreated } from "@/feature/dispatch/application/usecases/service";
import { logger } from "@/config/logger";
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
      // AXY-32 投送开通钩子(S-4):会话建立即以用户自身凭据注册其名下
      // 启用规则 schedule;失败留痕不阻断会话创建(E-1,fire-and-forget)
      void syncOnSessionCreated(_userId, input.agentId, cookie).catch(
        (error: unknown) => {
          logger.warn(
            { err: error, userId: _userId, agentId: input.agentId },
            "投送开通注册失败",
          );
        },
      );
      return created;
    },
  );
  return respondWith(result);
}

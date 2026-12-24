/**
 * 挂起回合中断端点(AXY-67,D-04):挂起态时经框架公开 interrupt 中断并
 * 等待落定,返回被置为待稍后作答的 AskUser tool_call 标识。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { ApiError } from "@/config/error";
import { AI_ERROR } from "@/share/ai/error";
import {
  getSessionStatus,
  interruptSession,
  readSessionAskUserState,
} from "@/share/ai/agent-client";
import { chatInterruptRequestSchema } from "@/feature/chat/validation";

const INTERRUPT_POLL_ATTEMPTS = 20;
const INTERRUPT_POLL_INTERVAL_MS = 100;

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
    chatInterruptRequestSchema,
    async (_userId, input) => {
      const status = await getSessionStatus(
        input.agentId,
        input.sessionId,
        cookie,
      );
      if (status !== "awaiting_external_result") {
        return { interrupted: false, toolCallIds: [] };
      }
      const states = await readSessionAskUserState(
        input.agentId,
        input.sessionId,
        cookie,
      );
      const pendingIds = states
        .filter((state) => state.status === "pending")
        .map((state) => state.toolCallId);
      try {
        await interruptSession(input.agentId, input.sessionId, cookie);
      } catch {
        throw new ApiError(AI_ERROR.ASK_USER_INTERRUPT_FAILED);
      }
      for (let attempt = 0; attempt < INTERRUPT_POLL_ATTEMPTS; attempt += 1) {
        const next = await getSessionStatus(
          input.agentId,
          input.sessionId,
          cookie,
        );
        if (next !== "awaiting_external_result") {
          return { interrupted: true, toolCallIds: pendingIds };
        }
        await new Promise((resolve) =>
          setTimeout(resolve, INTERRUPT_POLL_INTERVAL_MS),
        );
      }
      throw new ApiError(AI_ERROR.ASK_USER_INTERRUPT_FAILED);
    },
  );
  return respondWith(result);
}

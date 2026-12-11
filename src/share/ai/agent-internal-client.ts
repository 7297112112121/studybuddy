/**
 * python 服务级内网客户端通用切面(AXY-30):Next→python 数据面,
 * x-service-token 鉴权(与 AGENT_SERVICE_TOKEN 同源对齐,对称
 * next_client.fetch_ok_data_service)。传输通用形归 agentFetchJsonService;
 * 资源半边(路径/载荷形断言)归本文件,失败原样上抛由调用方分臂。
 */
import { z } from "zod";

const AGENT_SERVICE_URL =
  process.env.AGENT_SERVICE_URL ?? "http://127.0.0.1:8000";
const SERVICE_TOKEN = process.env.AGENT_SERVICE_TOKEN ?? "";
const JSON_TIMEOUT_MS = 15_000;

const BUTLER_STATE_PATH = "/internal/butler/state";
const BUTLER_DELIVER_PATH = "/internal/butler/deliver";

/** GET /internal/butler/state 响应消费面(wire snake_case 零镜像)。 */
const butlerStateSchema = z.object({
  agent_id: z.string().nullable(),
  user_has_agent: z.boolean(),
});

/** 服务级传输通用形:令牌头注入,无会话 cookie;非 2xx 原样上抛。 */
async function agentFetchJsonService(
  path: string,
  init?: RequestInit,
): Promise<unknown> {
  const response = await fetch(`${AGENT_SERVICE_URL}${path}`, {
    ...init,
    headers: { "x-service-token": SERVICE_TOKEN, ...init?.headers },
    signal: AbortSignal.timeout(JSON_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`agent-service 内网响应状态 ${response.status}`);
  }
  return response.json();
}

/** 管家定位 + 属主判定查询载荷(wire snake_case 经映射为 camelCase)。 */
export type ButlerState = { agentId: string | null; userHasAgent: boolean };

/** GET /internal/butler/state?user_id=:失败(网络/契约偏离)原样上抛,
    由调用方按 E-3 保守跳过处理。 */
export async function fetchButlerState(userId: string): Promise<ButlerState> {
  const payload = butlerStateSchema.parse(
    await agentFetchJsonService(
      `${BUTLER_STATE_PATH}?user_id=${encodeURIComponent(userId)}`,
    ),
  );
  return { agentId: payload.agent_id, userHasAgent: payload.user_has_agent };
}

/** POST /internal/butler/deliver:HintBlock 事实投递(agent_id 经 python
    侧核验,非管家拒绝);失败原样上抛,由调用方按 E-1 failed 处理。 */
export async function deliverButlerHint(input: {
  userId: string;
  sessionId: string;
  agentId: string;
}): Promise<void> {
  await agentFetchJsonService(BUTLER_DELIVER_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      user_id: input.userId,
      session_id: input.sessionId,
      agent_id: input.agentId,
    }),
  });
}

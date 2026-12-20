/**
 * agent 记忆开关内部读端点（AXY-57）：python 记忆中间件工厂按 agent 反查
 * 是否开启长期记忆。服务级令牌守卫（AGENT_SERVICE_TOKEN），无会话语义；
 * agentId 必填；缺行/预定义实例按关闭（false）；查询异常留痕归
 * LOAD_FAILED。
 */
import { respondWith } from "@/app/api/contract";
import { API_ERROR } from "@/config/error";

export async function GET(_request: Request): Promise<Response> {
  void _request;
  // TODO(AXY-57):服务令牌守卫、agentId 复验与记忆开关查询（plan_and_implement）
  return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
}

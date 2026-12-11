/**
 * admin 投送规则集合端点:清单(GET,按 agentId 过滤)与创建(POST)走
 * 管理员契约变体;创建即启用经前端风险确认(BR-3)。
 */
import {
  respondWith,
  withAdminApiContract,
} from "@/app/api/contract";
import { createDispatchRule } from "@/feature/dispatch/application/usecases/service";
import { listDispatchRules } from "@/feature/dispatch/application/usecases/queries";
import {
  dispatchRuleCreateSchema,
  dispatchRulesQuerySchema,
} from "@/feature/dispatch/validation";

/** 投送规则清单读端点:按 agentId 查询(投送区段取数用)。 */
export async function GET(request: Request): Promise<Response> {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withAdminApiContract(
    request,
    query,
    dispatchRulesQuerySchema,
    (_userId, input) => listDispatchRules(input.agentId),
  );
  return respondWith(result);
}

/** 投送规则创建写端点(AC-1):回规则 id。 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    dispatchRuleCreateSchema,
    (userId, input) => createDispatchRule(input, userId),
  );
  return respondWith(result);
}

/** 计划集合端点:读(GET 名下计划)与写(POST 新建计划)共用同一契约切面。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import {
  createPlan,
  listPlans,
} from "@/feature/plan/application/usecases/service";
import { planCreateInputSchema } from "@/feature/plan/validation";

/** 计划集合读端点:返回本人名下计划视图集合(仅属主)。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => listPlans(userId),
  );
  return respondWith(result);
}

/** 计划写端点:新建计划,成功读回计划视图。 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    planCreateInputSchema,
    (userId, input) => createPlan(userId, input),
  );
  return respondWith(result);
}

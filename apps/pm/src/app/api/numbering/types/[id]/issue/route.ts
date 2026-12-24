/** 取号端点:POST 一号一取(BR-02/BR-04,事务内 FOR UPDATE 方案 B)。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { issueNumber } from "@/feature/numbering/application/usecases/service";

type RouteContext = { params: Promise<{ id: string }> };

/** 取号写端点:返回新编号(EV-01),冲突/不存在归一域码。 */
export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => issueNumber(userId, id),
  );
  return respondWith(result);
}

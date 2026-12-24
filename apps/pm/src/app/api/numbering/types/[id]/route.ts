/** 单条类型端点:基线录入(PUT,BR-06)与软删(DELETE,BR-05,客户端先弹确认)。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import {
  deleteNumberingType,
  updateNumberingBaseline,
} from "@/feature/numbering/application/usecases/service";
import { numberingBaselineUpdateInputSchema } from "@/feature/numbering/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 基线录入写端点:BR-06 只增不减,回更新后视图。 */
export async function PUT(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    numberingBaselineUpdateInputSchema,
    (userId, input) => updateNumberingBaseline(userId, id, input),
  );
  return respondWith(result);
}

/** 删除写端点:BR-05 全类型软删(确认弹窗在客户端),占用记录保留。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deleteNumberingType(userId, id),
  );
  return respondWith(result);
}

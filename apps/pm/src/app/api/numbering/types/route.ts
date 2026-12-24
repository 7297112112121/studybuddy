/** 编号类型集合端点:读(GET active 列表,含内置)与写(POST 新增)共用同一契约切面。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { createNumberingType } from "@/feature/numbering/application/usecases/service";
import { listNumberingTypes } from "@/feature/numbering/application/usecases/queries";
import { numberingTypeCreateInputSchema } from "@/feature/numbering/validation";

/** 类型列表读端点:active 类型视图集合(含内置 user/admin/item)。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => listNumberingTypes(userId),
  );
  return respondWith(result);
}

/** 类型新增写端点:BR-03 前缀校验(切面 zod)与全库唯一(含软删)后创建。 */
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
    numberingTypeCreateInputSchema,
    (userId, input) => createNumberingType(userId, input),
  );
  return respondWith(result);
}

/** 单条内容端点:读(GET 详情)、保存(PUT,BR-01)、删除(DELETE,BR-02)。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { getEntry } from "@/feature/content/application/usecases/queries";
import {
  deleteEntry,
  saveEntry,
} from "@/feature/content/application/usecases/service";
import { entrySaveInputSchema } from "@/feature/content/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 详情读端点:聚合根+全部组成文件。 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => getEntry(userId, id),
  );
  return respondWith(result);
}

/** 保存写端点:版本戳比对(BR-01),冲突 409 提示覆盖/放弃。 */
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
    entrySaveInputSchema,
    (userId, input) => saveEntry(userId, id, input),
  );
  return respondWith(result);
}

/** 删除写端点:BR-02 软删,列表与导出立即排除。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deleteEntry(userId, id),
  );
  return respondWith(result);
}

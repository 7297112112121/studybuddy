/** 重命名/移动端点(ITEM-7 D-03):版本戳比对(C-05),冲突 409,审计留痕。 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { renameEntry } from "@/feature/content/application/usecases/service";
import { renameMoveInputSchema } from "@/feature/content/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 重命名/移动写端点:doc 改目录/文件名,package 改目录名;目标占用/版本不符 409。 */
export async function PATCH(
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
    renameMoveInputSchema,
    (userId, input) => renameEntry(userId, id, input),
  );
  return respondWith(result);
}

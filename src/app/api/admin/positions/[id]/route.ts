/** admin 域单条职位端点:修改(PUT)与删除(DELETE)走管理员契约变体;
 *  删除即硬删(移出清单,不追溯已创建的用户级角色)。 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { deletePosition, updatePosition } from "@/feature/position/application/usecases/service";
import { positionUpdateSchema } from "@/validation/admin";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

type RouteContext = { params: Promise<{ id: string }> };

/** 职位修改写端点:PATCH 语义(仅提交字段参与合并)。 */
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
  const result = await withAdminApiContract(
    request,
    body,
    positionUpdateSchema,
    (userId, input) => updatePosition(id, input, userId),
  );
  return respondWith(result);
}

/** 职位删除写端点:无请求体,硬删。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    (userId) => deletePosition(id, userId),
  );
  return respondWith(result);
}

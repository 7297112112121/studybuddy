/**
 * 单条用户角色端点:改(PATCH)与删(DELETE)共用统一契约切面;角色
 * 不存在或不属于该用户按未找到(NOT_FOUND)归一。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { deleteUserRole, updateUserRole } from "@/feature/user-role/application/usecases/service";
import { NO_INPUT_SCHEMA } from "@/validation/contract";
import { userRoleUpdateSchema } from "@/validation/user-role";

type RouteContext = { params: Promise<{ agentId: string }> };

/** 修改指定角色(名称与提示词至少提交一项);回执为修改后角色视图。 */
export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { agentId } = await context.params;
  const cookie = request.headers.get("cookie") ?? "";
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    userRoleUpdateSchema,
    (userId, input) => updateUserRole(userId, agentId, input, cookie),
  );
  return respondWith(result);
}

/** 删除指定角色;框架侧级联删其全部会话,角色行与对话记录一并移除。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { agentId } = await context.params;
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deleteUserRole(userId, agentId, cookie),
  );
  return respondWith(result);
}

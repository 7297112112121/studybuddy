/**
 * admin 域工具条目端点:元数据编辑(PATCH,key 与分类不可改)走管理员
 * 契约变体;禁用踢出与启用归 state 子端点。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { updateTool } from "@/services/tool/service";
import { adminToolUpdateSchema } from "@/validation/admin";

type RouteContext = { params: Promise<{ id: string }> };

/** 工具元数据编辑写端点:名称/描述/连接信息/团队标记;key 与分类不可改。 */
export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const cookie = request.headers.get("cookie") ?? "";
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    adminToolUpdateSchema,
    (_userId, input) => updateTool(id, input, cookie),
  );
  return respondWith(result);
}

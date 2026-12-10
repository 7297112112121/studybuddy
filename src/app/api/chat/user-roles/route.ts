/**
 * 用户角色集合端点:列表(GET)与创建(POST);创建对同一职位已有角色
 * 等同修改(不产生第二个),回执为角色视图。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { listUserRoles } from "@/feature/user-role/application/usecases/queries";
import { upsertUserRole } from "@/feature/user-role/application/usecases/service";
import { NO_INPUT_SCHEMA } from "@/validation/contract";
import { userRoleUpsertSchema } from "@/validation/user-role";

/** 读端点:列归属用户的全部用户级角色(角色列表用户段取数)。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    (userId) => listUserRoles(userId),
  );
  return respondWith(result);
}

/** 写端点:创建用户级角色(同职位已有转修改),回执为角色视图。 */
export async function POST(request: Request): Promise<Response> {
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
    userRoleUpsertSchema,
    (userId, input) => upsertUserRole(userId, input, cookie),
  );
  return respondWith(result);
}

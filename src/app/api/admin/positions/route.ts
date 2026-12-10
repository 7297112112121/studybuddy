/**
 * admin 域职位集合端点:清单(GET)与新增(POST)走管理员契约变体;
 * 职位为创建底稿,无发布语义、不进用户角色列表。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { listPositions } from "@/feature/position/application/usecases/queries";
import { createPosition } from "@/feature/position/application/usecases/service";
import { positionCreateSchema } from "@/validation/admin";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

/** 职位清单读端点:全量职位,管理页取数用。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => listPositions(),
  );
  return respondWith(result);
}

/** 职位新增写端点:名称唯一预检在服务层,重复归一输入无效(INVALID_INPUT)。 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    positionCreateSchema,
    (userId, input) => createPosition(input, userId),
  );
  return respondWith(result);
}

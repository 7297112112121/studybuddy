/**
 * admin 域工具状态端点:启用/禁用(POST)走管理员契约变体;禁用即
 * 物理踢出(同事务删关联),confirmKick 为确认弹窗服务端防线。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { setToolState } from "@/feature/tool/application/usecases/service";
import { adminToolStateSchema } from "@/feature/tool/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 工具启用/禁用写端点:事务内行锁串行门控判定与踢出写。 */
export async function POST(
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
    adminToolStateSchema,
    (userId, input) => setToolState(id, input, userId),
  );
  return respondWith(result);
}

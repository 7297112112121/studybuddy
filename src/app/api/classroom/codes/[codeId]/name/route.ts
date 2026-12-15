/**
 * 课堂代码名称端点(AI 重命名,AXY-39 D-09):名称规则复用 validation 同一
 * 真源(BR-2);份不存在或非本人由用例归一未找到(NOT_FOUND)。用例为设计
 * 骨架,实现归实现波次。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { renameClassroomCode } from "@/feature/classroom/application/usecases/service";
import { renameClassroomCodeInputSchema } from "@/feature/classroom/validation";

type RouteContext = { params: Promise<{ codeId: string }> };

/** 重命名指定份:名称唯一冲突归一唯一冲突域码,载荷为列表项形态视图。 */
export async function PUT(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { codeId } = await context.params;
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    renameClassroomCodeInputSchema,
    (userId, input) => renameClassroomCode(userId, codeId, input),
  );
  return respondWith(result);
}

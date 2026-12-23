/**
 * 单份课堂代码端点:读(GET)、覆盖保存(PUT)与 AI 删除(DELETE)共用同一
 * 契约切面;份不存在或非本人由用例归一未找到(NOT_FOUND)。
 */
import {
  respondWith,
  withSessionApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import { getClassroomCode } from "@/feature/classroom/application/usecases/queries";
import {
  deleteClassroomCode,
  saveClassroomCode,
} from "@/feature/classroom/application/usecases/service";
import { saveClassroomCodeInputSchema } from "@/feature/classroom/validation";

type RouteContext = { params: Promise<{ codeId: string }> };

/** 读指定份:载荷为按份视图。 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { codeId } = await context.params;
  const result = await withSessionApiContract(
    request,
    {},
    NO_INPUT_SCHEMA,
    (userId) => getClassroomCode(userId, codeId),
  );
  return respondWith(result);
}

/** 覆盖保存指定份:内容+语言同次写入,成功无载荷。 */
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
    saveClassroomCodeInputSchema,
    (userId, input) => saveClassroomCode(userId, codeId, input),
  );
  return respondWith(result);
}

/** AI 删除执行段:删除确认证据由 agent-service 删除工具经 AskUser 校验
 *  (BR-5);级联删除该份运行记录(D-15)。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { codeId } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deleteClassroomCode(userId, codeId),
  );
  return respondWith(result);
}

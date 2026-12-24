/**
 * 交互会话终止端点:会话守卫、入参复验与错误翻译均在契约切面内完成;
 * 覆盖式重跑与离开终止处置共用,载荷为已终止记录视图。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { terminateInteractiveRun } from "@/feature/classroom/application/usecases/interactive-run";
import { classroomRunTerminateInputSchema } from "@/feature/classroom/validation";

/** 交互会话终止端点(POST):载荷为已终止记录视图。 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    classroomRunTerminateInputSchema,
    (userId, input) => terminateInteractiveRun(userId, input),
  );
  return respondWith(result);
}

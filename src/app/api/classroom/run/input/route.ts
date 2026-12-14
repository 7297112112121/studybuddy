/**
 * 交互会话输入提交端点:会话守卫、入参复验与错误翻译均在契约切面内完成;
 * 空串允许提交(等价回车),校验仅限长度。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { submitInteractiveRun } from "@/feature/classroom/application/usecases/interactive-run";
import { classroomRunInputMessageSchema } from "@/feature/classroom/validation";

/** 交互会话输入提交端点(POST):载荷为空成功语义。 */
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
    classroomRunInputMessageSchema,
    (userId, input) => submitInteractiveRun(userId, input),
  );
  return respondWith(result);
}

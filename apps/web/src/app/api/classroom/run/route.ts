/**
 * 课堂代码运行端点(D-11 单入口统一通道):会话守卫、入参复验与错误翻译
 * 均在契约切面内完成;载荷为交互会话标识视图,下行事件经流端点 SSE 下发。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { startInteractiveRunSession } from "@/feature/classroom/application/usecases/interactive-run";
import { classroomRunInputSchema } from "@/feature/classroom/validation";

/** 课堂代码运行端点(POST):载荷为交互会话标识视图。 */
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
    classroomRunInputSchema,
    (userId, input) => startInteractiveRunSession(userId, input),
  );
  return respondWith(result);
}

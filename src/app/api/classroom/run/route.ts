/**
 * 课堂代码运行端点:会话守卫、入参复验与错误翻译均在契约切面内完成;
 * 载荷为运行结果视图(终态一次写入)。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { runClassroomCode } from "@/feature/classroom/application/usecases/run";
import { classroomRunInputSchema } from "@/feature/classroom/validation";

/** 课堂代码运行端点(POST):载荷为运行结果视图。 */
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
    (userId, input) => runClassroomCode(userId, input),
  );
  return respondWith(result);
}

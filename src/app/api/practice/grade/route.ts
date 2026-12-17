/**
 * 简答批改端点(AXY-46):会话守卫、入参复验与错误翻译均在契约切面内
 * 完成;业务主体在 practice service(gradeShortAnswer),批改失败归
 * AI_GRADING_FAILED(503,BR-05 不落定)。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { gradeShortAnswer } from "@/feature/practice/application/usecases/service";
import { practiceGradeInputSchema } from "@/feature/practice/validation";

/** 简答批改端点(POST):载荷为批改回执视图(三值判定+逐点点评)。 */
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
    practiceGradeInputSchema,
    (userId, input) =>
      gradeShortAnswer(userId, input, request.headers.get("cookie") ?? ""),
  );
  return respondWith(result);
}

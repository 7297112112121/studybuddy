/**
 * 课堂草稿端点:读(GET)与覆盖保存(PUT)共用同一契约切面,会话守卫、
 * 入参复验与错误翻译均在切面内完成。
 */
import { z } from "zod";

import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { getClassroomDraft } from "@/feature/classroom/application/usecases/queries";
import { saveClassroomDraft } from "@/feature/classroom/application/usecases/service";
import { classroomDraftInputSchema } from "@/feature/classroom/validation";

/** 草稿读端点:载荷为草稿视图,从未保存过为 null(空态)。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    {},
    z.object({}),
    (userId) => getClassroomDraft(userId),
  );
  return respondWith(result);
}

/** 草稿写端点:整体覆盖保存(内容+语言),成功无载荷。 */
export async function PUT(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    classroomDraftInputSchema,
    (userId, input) => saveClassroomDraft(userId, input),
  );
  return respondWith(result);
}

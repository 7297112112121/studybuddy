/**
 * 课堂代码端点族:列表读(GET)与新建(POST)共用同一契约切面,会话守卫、
 * 入参复验与错误翻译均在切面内完成。
 */
import { z } from "zod";

import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { listClassroomCodes } from "@/feature/classroom/application/usecases/queries";
import { createClassroomCode } from "@/feature/classroom/application/usecases/service";
import { createClassroomCodeInputSchema } from "@/feature/classroom/validation";

/** 课堂代码列表端点:载荷为列表视图(items+上次打开指针)。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    {},
    z.object({}),
    (userId) => listClassroomCodes(userId),
  );
  return respondWith(result);
}

/** 课堂代码新建端点:载荷为新建份视图;名称唯一冲突归一唯一冲突域码。 */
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
    createClassroomCodeInputSchema,
    (userId, input) => createClassroomCode(userId, input),
  );
  return respondWith(result);
}

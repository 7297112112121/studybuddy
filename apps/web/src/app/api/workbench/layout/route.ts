/**
 * 工作台摆放端点:读(GET)与写(PUT)共用同一契约切面,会话守卫、
 * 入参复验与错误翻译均在切面内完成。
 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { loadWorkbenchLayout } from "@/feature/workbench/application/usecases/queries";
import { saveWorkbenchLayout } from "@/feature/workbench/application/usecases/service";
import { workbenchLayoutInputSchema } from "@/feature/workbench/validation";

/** 摆放读端点:按会话账号返回保存的摆放,无记录返回默认三卡。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => loadWorkbenchLayout(userId),
  );
  return respondWith(result);
}

/** 摆放写端点:整表覆盖当前有序卡片类型列表。 */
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
    workbenchLayoutInputSchema,
    (userId, input) => saveWorkbenchLayout(userId, input),
  );
  return respondWith(result);
}

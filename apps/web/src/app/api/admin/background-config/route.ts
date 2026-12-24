/**
 * 文件作用:站点背景配置管理端点:读(GET)与更新(PUT)走管理员契约变体;
 * 端点壳零业务逻辑,入参复验、管理员判定与错误归一由契约切面承载。
 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withAdminApiContract,
} from "@/app/api/contract";
import { getSiteBackgroundConfig } from "@/feature/site-background/application/usecases/queries";
import { updateSiteBackgroundConfig } from "@/feature/site-background/application/usecases/service";
import { siteBackgroundConfigUpdateSchema } from "@/feature/site-background/validation";

/** 读端点:当前站点背景配置,管理面板取数用。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => getSiteBackgroundConfig(),
  );
  return respondWith(result);
}

/** 写端点:更新站点背景配置(即改即存,两项整体提交)。 */
export async function PUT(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    siteBackgroundConfigUpdateSchema,
    (_userId, input) => updateSiteBackgroundConfig(input),
  );
  return respondWith(result);
}

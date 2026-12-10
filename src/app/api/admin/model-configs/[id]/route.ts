/**
 * admin 域模型配置条目端点:更新(PATCH,apiKey 留空=保留旧值)与删除
 * (DELETE,存在 agent 绑定时阻止)走管理员契约变体;框架凭据与 Next
 * 配置行双侧同删。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import {
  deleteModelConfig,
  updateModelConfig,
} from "@/feature/model-config/application/usecases/service";
import { modelConfigUpdateSchema } from "@/validation/admin";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

/** 模型配置更新写端点:全量提交更新字段,apiKey 空则补旧值。 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const { id } = await context.params;
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    modelConfigUpdateSchema,
    (_userId, input) => updateModelConfig(id, input, cookie),
  );
  return respondWith(result);
}

/** 模型配置删除写端点:绑定引用检查通过后框架凭据与配置行同删。 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const { id } = await context.params;
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => deleteModelConfig(id, cookie),
  );
  return respondWith(result);
}

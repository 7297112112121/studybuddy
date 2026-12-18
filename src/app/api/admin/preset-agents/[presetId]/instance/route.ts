/**
 * admin 域预定义实例化端点:添加即两步事务唯一通道(AXY-50,BR-02
 * 防重服务端原子判定;框架创建失败回滚登记行)。
 */
import {
  respondWith,
  withAdminApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import { addPresetInstance } from "@/feature/preset-agent/application/usecases/service";

type RouteContext = { params: Promise<{ presetId: string }> };

/** 预定义实例化写端点:按定义文件快照创建属主实例,回框架 agent id。 */
export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { presetId } = await context.params;
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async (userId) => addPresetInstance({ presetId, userId, cookie }),
  );
  return respondWith(result);
}

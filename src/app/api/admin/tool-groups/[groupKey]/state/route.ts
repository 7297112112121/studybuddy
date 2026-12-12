/**
 * admin 域工具组状态端点(AC-6,S-12):组级整体启停(POST)走管理员
 * 契约变体;组停用即四成员联动踢出(禁用即踢出先例沿用),confirmKick
 * 为确认弹窗服务端防线。处理体为骨架占位。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { setToolGroupState } from "@/feature/tool/application/usecases/service";
import { adminToolStateSchema } from "@/feature/tool/validation";

type RouteContext = { params: Promise<{ groupKey: string }> };

/** 工具组启停写端点:骨架占位返回加载失败,实现波次接组级启停 usecase。 */
export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { groupKey } = await context.params;
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    adminToolStateSchema,
    async (userId, input) => setToolGroupState(groupKey, input, userId),
  );
  return respondWith(result);
}

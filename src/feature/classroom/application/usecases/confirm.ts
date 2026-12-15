/**
 * 文件作用:课堂代码 AI 删除两段式确认用例(AXY-39,机制对齐计划域
 * confirm.ts):创建段生成 requestId 落 Redis TTL 当轮有效(BR-6);执行段
 * 确认标记校验归 service.deleteClassroomCode(BR-5)。设计骨架,实现归
 * 实现波次。
 */
import type { ClassroomConfirmRequestView } from "@/feature/classroom/validation";

/**
 * 创建段:代码存在且属本人校验(否则未找到 NOT_FOUND)→ 生成 requestId
 * 落 Redis TTL(当轮有效)→ 返回确认请求视图(载荷含卡片展示名称)。
 * 设计骨架,实现归实现波次。
 */
export async function createClassroomConfirmRequest(
  userId: string,
  codeId: string,
): Promise<ClassroomConfirmRequestView> {
  void userId;
  void codeId;
  // TODO(AXY-39 实现波次):归属校验→Redis 确认标记写入(TTL 当轮)→返回视图
  throw new Error("NOT_IMPLEMENTED: AXY-39 实现波次");
}

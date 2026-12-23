/**
 * 课表 PDF 上传端点(AXY-63):POST JSON(第 1 周周一同 data URL),
 * 单次请求内校验→提取→解析→全部校验→单事务批量写入,失败整份不写。
 * 端点壳(design 步骤 3):契约接入与用例调用待实现阶段补齐。
 */
export async function POST(_request: Request): Promise<Response> {
  throw new Error(
    "Not implemented: POST /api/calendar/timetable-courses/upload",
  );
}

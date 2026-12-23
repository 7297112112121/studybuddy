/**
 * 课表课程集合端点(AXY-63):
 * - GET ?week= 周一锚点读该周课程日程视图(与既有条目视图同形 + courseId);
 * - POST 手动创建一门课程规则。
 * 端点壳(design 步骤 3):契约接入与用例调用待实现阶段补齐。
 */
export async function GET(_request: Request): Promise<Response> {
  throw new Error("Not implemented: GET /api/calendar/timetable-courses");
}

export async function POST(_request: Request): Promise<Response> {
  throw new Error("Not implemented: POST /api/calendar/timetable-courses");
}

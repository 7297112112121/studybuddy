/**
 * 课表课程单课端点(AXY-63):PUT 整门更新(事项/具体内容/时间范围)、
 * DELETE 整门删除;不存在或非本人返 NOT_FOUND。
 * 端点壳(design 步骤 3):契约接入与用例调用待实现阶段补齐。
 */
export async function PUT(
  _request: Request,
  _context: { params: Promise<{ id: string }> },
): Promise<Response> {
  throw new Error("Not implemented: PUT /api/calendar/timetable-courses/[id]");
}

export async function DELETE(
  _request: Request,
  _context: { params: Promise<{ id: string }> },
): Promise<Response> {
  throw new Error(
    "Not implemented: DELETE /api/calendar/timetable-courses/[id]",
  );
}

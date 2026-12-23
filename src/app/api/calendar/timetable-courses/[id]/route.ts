/**
 * 课表课程单课端点(AXY-63):PUT 整门更新(事项/具体内容/时间范围)、
 * DELETE 整门删除;不存在或非本人返 NOT_FOUND。
 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import {
  deleteTimetableCourse,
  updateTimetableCourse,
} from "@/feature/calendar/application/usecases/timetable-service";
import { timetableCourseUpdateInputSchema } from "@/feature/calendar/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    timetableCourseUpdateInputSchema,
    (userId, input) => updateTimetableCourse(userId, id, input),
  );
  return respondWith(result);
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deleteTimetableCourse(userId, id),
  );
  return respondWith(result);
}
